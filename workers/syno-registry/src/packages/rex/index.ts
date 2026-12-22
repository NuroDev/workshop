import { safeFetch } from '@result/fetch';
import { Result } from 'better-result';
import { z } from 'zod';

import type { RegistryPackage } from '#/lib/package.ts';
import { resolveArchFamily } from '#/lib/platform.ts';
import type { ArchFamily } from '#/lib/platform.ts';
import {
	digestSpkBuild,
	formatCreateTime,
	formatInfo,
	hashLayout,
	layoutSpk,
	streamSpk,
} from '#/lib/spk/build.ts';
import type { SpkFile, SpkLayout } from '#/lib/spk/build.ts';
import { cachedSpkDigest } from '#/lib/spk/digest.ts';
import iconSmallUrl from '#/packages/rex/icon-64.png?inline';
// Rex's own app icon, from superlogical.com, at the sizes DSM 7 asks for.
import iconLargeUrl from '#/packages/rex/icon-256.png?inline';

const RELEASE_URL = 'https://blob.superlogical.com/api/releases/rex/stable';

const USER_AGENT = 'syno-registry (Cloudflare Worker)';

/**
 * The packaging's own revision. Bump it whenever `INFO`, the scripts or the
 * conf files change, so DSM offers the repackaged release as an update.
 */
const PACKAGE_REVISION = 1;

/** DSM caps every number in a package version at 2^31 - 1. */
const MAX_VERSION_NUMBER = 2 ** 31 - 1;

/** DSM 7.0's first build, and the oldest DSM that knows run-as `package`. */
const OS_MIN_VER = '7.0-40000';

/**
 * Rex's Linux builds, keyed by the arch family each runs on. Rex names them
 * after Go's architectures. It ships nothing for 32-bit ARM or x86.
 */
const REX_ARCHS = {
	armv8: 'arm64',
	x86_64: 'amd64',
} as const satisfies Partial<Record<ArchFamily, string>>;

export interface RexArch {
	/** The arch family the SPK's `INFO` declares, and DSM installs it on. */
	dsm: keyof typeof REX_ARCHS;
	/** The architecture in Rex's artifact name, such as `rex-linux-amd64.tar.gz`. */
	rex: (typeof REX_ARCHS)[keyof typeof REX_ARCHS];
}

/**
 * Resolves the Rex build for a Synology-reported platform or arch family, or
 * `undefined` when Rex publishes no Linux build for it.
 */
export function resolveRexArch(platform: string): RexArch | undefined {
	const family = resolveArchFamily(platform);
	if (family !== 'armv8' && family !== 'x86_64') return undefined;
	return { dsm: family, rex: REX_ARCHS[family] };
}

const ArtifactSchema = z.object({
	arch: z.string(),
	downloadUrl: z.url({ protocol: /^https$/ }),
	filename: z.string(),
	os: z.string(),
	sha256: z.string().regex(/^[0-9a-f]{64}$/),
	size: z.number().int().positive(),
});

type Artifact = z.infer<typeof ArtifactSchema>;

/**
 * One release of Rex's stable channel. Only plain `x.y.z` versions are
 * accepted, since DSM allows nothing but numbers in a package version.
 */
const ReleaseSchema = z.object({
	artifacts: z.array(ArtifactSchema),
	commit: z.string().regex(/^[0-9a-f]{40}$/),
	createdAt: z.iso.datetime(),
	version: z.string().regex(/^\d+\.\d+\.\d+$/),
});

type Release = z.infer<typeof ReleaseSchema>;

/**
 * The DSM package version for a Rex release. The build number encodes the
 * release and the packaging revision, so it rises with every release as the
 * developer guide asks, and `1.0.1` becomes `1.0.1-10000011`.
 */
function toDsmVersion(version: string): Result<string, Error> {
	const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
	const build = ((major * 1000 + minor) * 1000 + patch) * 10 + PACKAGE_REVISION;
	if (minor >= 1000 || patch >= 1000 || build > MAX_VERSION_NUMBER)
		return Result.err(new Error(`Rex version out of DSM's range: ${version}`));

	return Result.ok(`${version}-${build}`);
}

function decodeDataUrl(url: string): Uint8Array<ArrayBuffer> {
	return Uint8Array.fromBase64(url.slice(url.indexOf(',') + 1));
}

const ICON = decodeDataUrl(iconLargeUrl);

const ICON_SMALL = decodeDataUrl(iconSmallUrl);

/**
 * Package metadata, shared by the catalog entry and the SPK's `INFO`. Rex is
 * Superlogical's; this registry, not Superlogical, assembles the package.
 */
const INFO = {
	desc: 'The multiplexer for all work. Installs the rex and rex-open commands and keeps them up to date. It does not run a Rex server.',
	distributor: 'NuroDev',
	distributor_url: 'https://nuro.dev',
	dname: 'Rex',
	maintainer: 'Superlogical',
	maintainer_url: 'https://www.superlogical.com/rex',
	package: 'rex',
} as const;

const NOOP_SCRIPT = '#!/bin/sh\n\nexit 0\n';

/**
 * Package Center creates the `/usr/local/bin` links only while a package is
 * running, so Rex has a start and stop with nothing to run. They record the
 * state in a file so that `status` reports it.
 */
const START_STOP_STATUS = `#!/bin/sh

# Rex runs no service here: "running" means rex and rex-open are linked onto
# PATH. Start and stop only record that state for status.
ENABLED="\${SYNOPKG_PKGVAR}/enabled"

case "$1" in
	start)
		touch "$ENABLED"
		;;
	stop)
		rm -f "$ENABLED"
		;;
	status)
		[ -f "$ENABLED" ] || exit 3
		;;
esac

exit 0
`;

/** Rex acts as `rex open` when it runs under the name `rex-open`. */
const POSTINST = `#!/bin/sh

ln -sf rex "\${SYNOPKG_PKGDEST}/rex-open"
`;

/** DSM 7 runs third-party packages and their scripts as the package's own user. */
const PRIVILEGE = {
	defaults: {
		'run-as': 'package',
	},
};

const RESOURCE = {
	'usr-local-linker': {
		bin: ['rex', 'rex-open'],
	},
};

function toJson(value: unknown): string {
	return `${JSON.stringify(value, null, '\t')}\n`;
}

function spkFilename(arch: RexArch['dsm'], version: string): string {
	return `rex-${arch}-${version}.spk`;
}

function findArtifact(release: Release, arch: RexArch): Artifact | undefined {
	return release.artifacts.find(
		(artifact) => artifact.filename === `rex-linux-${arch.rex}.tar.gz`,
	);
}

/**
 * Lays out the SPK for one release and architecture. Rex's
 * `rex-linux-<arch>.tar.gz` holds just the `rex` binary at its root, so it is
 * the package's `package.tgz` byte for byte. The release's own timestamp is
 * every entry's mtime, so the same release always yields the same package.
 */
function layoutRexSpk(options: {
	arch: RexArch;
	artifact: Artifact;
	release: Release;
	version: string;
}): SpkLayout {
	const created = new Date(options.release.createdAt);

	const files: Array<SpkFile> = [
		{
			content: formatInfo({
				arch: options.arch.dsm,
				create_time: formatCreateTime(created),
				description: INFO.desc,
				displayname: INFO.dname,
				distributor: INFO.distributor,
				distributor_url: INFO.distributor_url,
				maintainer: INFO.maintainer,
				maintainer_url: INFO.maintainer_url,
				os_min_ver: OS_MIN_VER,
				package: INFO.package,
				silent_install: 'yes',
				silent_uninstall: 'yes',
				silent_upgrade: 'yes',
				thirdparty: 'yes',
				version: options.version,
			}),
			name: 'INFO',
		},
		{ content: ICON_SMALL, name: 'PACKAGE_ICON.PNG' },
		{ content: ICON, name: 'PACKAGE_ICON_256.PNG' },
		{ content: toJson(PRIVILEGE), name: 'conf/privilege' },
		{ content: toJson(RESOURCE), name: 'conf/resource' },
		{ content: POSTINST, name: 'scripts/postinst' },
		{ content: NOOP_SCRIPT, name: 'scripts/postuninst' },
		{ content: NOOP_SCRIPT, name: 'scripts/postupgrade' },
		{ content: NOOP_SCRIPT, name: 'scripts/preinst' },
		{ content: NOOP_SCRIPT, name: 'scripts/preuninst' },
		{ content: NOOP_SCRIPT, name: 'scripts/preupgrade' },
		{ content: START_STOP_STATUS, name: 'scripts/start-stop-status' },
	];

	return layoutSpk({
		files,
		mtime: Math.floor(created.getTime() / 1000),
		packageSize: options.artifact.size,
	});
}

async function fetchArtifact(
	artifact: Artifact,
	timeout?: number,
): Promise<Result<ReadableStream, Error>> {
	const response = await safeFetch(artifact.downloadUrl, {
		headers: { 'User-Agent': USER_AGENT },
		...(timeout ? { timeout } : {}),
	});
	if (response.isErr())
		return Result.err(
			new Error(`Rex artifact fetch failed: ${response.error.message}`, {
				cause: response.error,
			}),
		);

	const body = response.value.body;
	if (!body) return Result.err(new Error('Rex artifact response carried no body'));

	return Result.ok(body);
}

/** Reads the current release of Rex's stable channel. */
async function fetchRelease(): Promise<Result<Release, Error>> {
	const result = await safeFetch(RELEASE_URL, {
		headers: {
			Accept: 'application/json',
			'User-Agent': USER_AGENT,
		},
		schema: ReleaseSchema,
		timeout: 10_000,
	});
	if (result.isErr())
		return Result.err(
			new Error(`Rex release fetch failed: ${result.error.message}`, {
				cause: result.error,
			}),
		);

	return Result.ok(result.value);
}

/**
 * Rex, from Superlogical's stable release channel. Rex publishes no `.spk`, so
 * this Worker builds one per release and serves it at
 * `/rex/<commit>/rex-<arch>-<version>.spk`.
 *
 * The package installs `rex`, links `rex` and `rex-open` into
 * `/usr/local/bin`, and runs no Rex server: DSM 7 would run it as the
 * package's own user, not as the person whose terminals it serves.
 */
export const rex: RegistryPackage = {
	download: async ({ filename, release: commit }) => {
		const arch = resolveRexArch(/^rex-([a-z0-9_]+)-/.exec(filename)?.[1] ?? '');
		if (!arch) return Result.ok(undefined);

		const release = await fetchRelease();
		if (release.isErr()) return release;
		// Stale links stop working once a newer release ships, and Package
		// Center fetches a fresh catalog before it retries.
		if (release.value.commit !== commit) return Result.ok(undefined);

		const version = toDsmVersion(release.value.version);
		if (version.isErr()) return version;
		if (spkFilename(arch.dsm, version.value) !== filename)
			return Result.ok(undefined);

		const artifact = findArtifact(release.value, arch);
		if (!artifact) return Result.ok(undefined);

		const layout = layoutRexSpk({
			arch,
			artifact,
			release: release.value,
			version: version.value,
		});
		const body = await fetchArtifact(artifact);
		if (body.isErr()) return body;

		return Result.ok({ body: streamSpk(layout, body.value), size: layout.size });
	},
	icon: { body: ICON, filename: 'icon.png', type: 'image/png' },
	id: 'rex',
	info: INFO,
	/**
	 * Unlike Tailscale's, a Rex entry is never served without a digest. The
	 * `md5` is what ties the package DSM installs to the artifact hash
	 * Superlogical publishes, so a failure to compute it is an `Err`.
	 */
	resolve: async (device, base) => {
		if (device.major < 7) return Result.ok(undefined);

		const arch = resolveRexArch(device.platform);
		if (!arch) return Result.ok(undefined);

		const release = await fetchRelease();
		if (release.isErr()) return release;

		const artifact = findArtifact(release.value, arch);
		if (!artifact) return Result.ok(undefined);

		const version = toDsmVersion(release.value.version);
		if (version.isErr()) return version;

		const layout = layoutRexSpk({
			arch,
			artifact,
			release: release.value,
			version: version.value,
		});
		const digest = await cachedSpkDigest({
			cacheKey: `${base}/digest/${artifact.sha256}/${await hashLayout(layout)}`,
			compute: async () => {
				const body = await fetchArtifact(artifact, 60_000);
				if (body.isErr()) return body;

				const built = await digestSpkBuild(layout, body.value);
				if (built.isErr()) return built;
				if (built.value.packageSha256 !== artifact.sha256)
					return Result.err(
						new Error(
							`Rex artifact failed its SHA-256 check: ${artifact.filename}`,
						),
					);

				return Result.ok(built.value.digest);
			},
		});
		if (digest.isErr()) return digest;

		return Result.ok({
			digest: digest.value,
			link: `${base}/${release.value.commit}/${spkFilename(arch.dsm, version.value)}`,
			version: version.value,
		});
	},
};
