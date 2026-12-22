import { safeFetch } from '@result/fetch';
import { Result } from 'better-result';
import { z } from 'zod';

import iconSmallUrl from '#/assets/rex-64.png?inline';
// Rex's own app icon, from superlogical.com, at the sizes DSM 7 asks for.
import iconLargeUrl from '#/assets/rex-256.png?inline';
import { isRexDsmArch, resolveRexArch } from '#/lib/arch.ts';
import type { RexArch } from '#/lib/arch.ts';
import type { CatalogEntry } from '#/lib/catalog.ts';
import { cachedSpkDigest, digestSpk, toHex } from '#/lib/spk.ts';
import type { SpkDigest } from '#/lib/spk.ts';
import { concatBytes, tarEnd, tarEntry, tarHeader, tarPadding } from '#/lib/tar.ts';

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

const ENCODER = new TextEncoder();

/**
 * Package metadata, shared by the catalog entry and the SPK's `INFO`. Rex is
 * Superlogical's; this registry, not Superlogical, assembles the package.
 */
const PACKAGE_INFO = {
	desc: 'The multiplexer for all work. Installs the rex and rex-open commands and keeps them up to date. It does not run a Rex server.',
	distributor: 'NuroDev',
	distributor_url: 'https://nuro.dev',
	dname: 'Rex',
	maintainer: 'Superlogical',
	maintainer_url: 'https://www.superlogical.com/rex',
	package: 'rex',
} as const;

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
 * An SPK laid out around an upstream artifact. The artifact's `.tar.gz`
 * already holds just the `rex` binary at its root, so it is the package's
 * `package.tgz` byte for byte: `head` is every other entry plus that entry's
 * header, and `tail` is its padding and the end of the archive.
 */
interface SpkLayout {
	artifact: Artifact;
	head: Uint8Array;
	size: number;
	tail: Uint8Array;
}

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

/** The 256 px icon, also served as the catalog's `thumbnail`. */
export const REX_ICON = decodeDataUrl(iconLargeUrl);

const REX_ICON_SMALL = decodeDataUrl(iconSmallUrl);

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

function formatCreateTime(date: Date): string {
	const iso = date.toISOString();
	return `${iso.slice(0, 10).replaceAll('-', '')}-${iso.slice(11, 19)}`;
}

function formatInfo(fields: Record<string, string>): string {
	return Object.entries(fields)
		.map(([key, value]) => `${key}="${value}"\n`)
		.join('');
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
 * Lays out the SPK for one release and architecture. Every byte comes from the
 * release and this module, with the release's own timestamp as every entry's
 * mtime, so the same release always yields the same package.
 */
function layoutSpk(options: {
	arch: RexArch;
	artifact: Artifact;
	release: Release;
	version: string;
}): SpkLayout {
	const created = new Date(options.release.createdAt);
	const mtime = Math.floor(created.getTime() / 1000);

	const info = formatInfo({
		arch: options.arch.dsm,
		create_time: formatCreateTime(created),
		description: PACKAGE_INFO.desc,
		displayname: PACKAGE_INFO.dname,
		distributor: PACKAGE_INFO.distributor,
		distributor_url: PACKAGE_INFO.distributor_url,
		maintainer: PACKAGE_INFO.maintainer,
		maintainer_url: PACKAGE_INFO.maintainer_url,
		os_min_ver: OS_MIN_VER,
		package: PACKAGE_INFO.package,
		silent_install: 'yes',
		silent_uninstall: 'yes',
		silent_upgrade: 'yes',
		thirdparty: 'yes',
		version: options.version,
	});

	const file = (name: string, content: string | Uint8Array, mode = 0o644): Uint8Array =>
		tarEntry(
			{ mode, mtime, name, type: 'file' },
			typeof content === 'string' ? ENCODER.encode(content) : content,
		);
	const directory = (name: string): Uint8Array =>
		tarHeader({ mode: 0o755, mtime, name, size: 0, type: 'directory' });
	const script = (name: string, content: string): Uint8Array =>
		file(`scripts/${name}`, content, 0o755);

	const head = concatBytes([
		file('INFO', info),
		file('PACKAGE_ICON.PNG', REX_ICON_SMALL),
		file('PACKAGE_ICON_256.PNG', REX_ICON),
		directory('conf/'),
		file('conf/privilege', `${JSON.stringify(PRIVILEGE, null, '\t')}\n`),
		file('conf/resource', `${JSON.stringify(RESOURCE, null, '\t')}\n`),
		directory('scripts/'),
		script('postinst', POSTINST),
		script('postuninst', NOOP_SCRIPT),
		script('postupgrade', NOOP_SCRIPT),
		script('preinst', NOOP_SCRIPT),
		script('preuninst', NOOP_SCRIPT),
		script('preupgrade', NOOP_SCRIPT),
		script('start-stop-status', START_STOP_STATUS),
		tarHeader({
			mode: 0o644,
			mtime,
			name: 'package.tgz',
			size: options.artifact.size,
			type: 'file',
		}),
	]);

	const padding = tarPadding(options.artifact.size);
	const tail = concatBytes([
		new Uint8Array(padding),
		tarEnd(head.length + options.artifact.size + padding),
	]);

	return {
		artifact: options.artifact,
		head,
		size: head.length + options.artifact.size + tail.length,
		tail,
	};
}

/**
 * Streams the SPK: the head, the artifact as it downloads, then the tail.
 * `FixedLengthStream` sends a `Content-Length` and errors the stream if the
 * artifact is not the size its release says.
 */
function streamSpk(
	layout: SpkLayout,
	artifact: ReadableStream<Uint8Array>,
): ReadableStream<Uint8Array> {
	const { readable, writable } = new FixedLengthStream(layout.size);

	const write = async (): Promise<void> => {
		const headWriter = writable.getWriter();
		await headWriter.write(layout.head);
		headWriter.releaseLock();

		await artifact.pipeTo(writable, { preventClose: true });

		const tailWriter = writable.getWriter();
		await tailWriter.write(layout.tail);
		await tailWriter.close();
	};

	// A failure errors `readable`, which is where the reader sees it.
	write().catch(() => undefined);

	return readable;
}

async function fetchArtifact(
	artifact: Artifact,
	timeout?: number,
): Promise<Result<ReadableStream<Uint8Array>, Error>> {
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

/**
 * Reads the current release of Rex's stable channel.
 *
 * Returns a {@link Result} so the caller can answer Package Center with a 502
 * rather than an empty catalog, which would read as "Rex was removed".
 */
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
 * Builds the SPK once to hash it. The artifact's SHA-256 is checked against
 * the release on the way through, so the `md5` DSM verifies a download
 * against is only ever the hash of a package around Superlogical's own bytes.
 */
async function computeDigest(layout: SpkLayout): Promise<Result<SpkDigest, Error>> {
	const body = await fetchArtifact(layout.artifact, 60_000);
	if (body.isErr()) return body;

	const [forSpk, forCheck] = body.value.tee();
	const sha256 = new crypto.DigestStream('SHA-256');

	const [digest, checksum] = await Promise.all([
		digestSpk(streamSpk(layout, forSpk)),
		forCheck.pipeTo(sha256).then(
			async () => toHex(await sha256.digest),
			() => undefined,
		),
	]);
	if (digest.isErr()) return digest;

	if (checksum !== layout.artifact.sha256)
		return Result.err(
			new Error(
				`Rex artifact failed its SHA-256 check: ${layout.artifact.filename}`,
			),
		);

	return digest;
}

/**
 * Builds Rex's catalog entry for one device, or `undefined` when Rex has no
 * package for it: DSM before 7, or a platform Rex ships no Linux build for.
 *
 * Unlike Tailscale's, a Rex entry is never served without a digest. The `md5`
 * is what ties the package DSM installs to the artifact hash Superlogical
 * publishes, so a failure to compute it is an `Err`.
 */
export async function buildRexEntry(options: {
	major: number;
	origin: string;
	platform: string;
}): Promise<Result<CatalogEntry | undefined, Error>> {
	if (options.major < 7) return Result.ok(undefined);

	const arch = resolveRexArch(options.platform);
	if (!arch) return Result.ok(undefined);

	const release = await fetchRelease();
	if (release.isErr()) return release;

	const artifact = findArtifact(release.value, arch);
	if (!artifact) return Result.ok(undefined);

	const version = toDsmVersion(release.value.version);
	if (version.isErr()) return version;

	const layout = layoutSpk({
		arch,
		artifact,
		release: release.value,
		version: version.value,
	});
	const layoutHash = toHex(await crypto.subtle.digest('SHA-256', layout.head));
	const digest = await cachedSpkDigest({
		cacheKey: `${options.origin}/digest/rex/${artifact.sha256}/${layoutHash}`,
		compute: () => computeDigest(layout),
	});
	if (digest.isErr()) return digest;

	return Result.ok({
		...PACKAGE_INFO,
		download_count: 0,
		link: `${options.origin}/rex/${release.value.commit}/${spkFilename(arch.dsm, version.value)}`,
		md5: digest.value.md5,
		price: 0,
		qinst: true,
		// Starting the package is what links rex onto PATH.
		qstart: true,
		qupgrade: true,
		recent_download_count: 0,
		size: digest.value.size,
		thumbnail: [`${options.origin}/rex/icon.png`],
		version: version.value,
	});
}

/**
 * Opens the SPK a catalog `link` names, or `undefined` when the link is not
 * for the current stable release. Stale links stop working once a newer
 * release ships, and Package Center fetches a fresh catalog before it retries.
 */
export async function openRexSpk(options: {
	commit: string;
	filename: string;
}): Promise<
	Result<{ body: ReadableStream<Uint8Array>; size: number } | undefined, Error>
> {
	const archName = /^rex-([a-z0-9_]+)-[\d.]+-\d+\.spk$/.exec(options.filename)?.[1];
	if (!archName || !isRexDsmArch(archName)) return Result.ok(undefined);

	const release = await fetchRelease();
	if (release.isErr()) return release;
	if (release.value.commit !== options.commit) return Result.ok(undefined);

	const version = toDsmVersion(release.value.version);
	if (version.isErr()) return version;
	if (spkFilename(archName, version.value) !== options.filename)
		return Result.ok(undefined);

	const arch = resolveRexArch(archName);
	const artifact = arch && findArtifact(release.value, arch);
	if (!arch || !artifact) return Result.ok(undefined);

	const layout = layoutSpk({
		arch,
		artifact,
		release: release.value,
		version: version.value,
	});
	const body = await fetchArtifact(artifact);
	if (body.isErr()) return body;

	return Result.ok({ body: streamSpk(layout, body.value), size: layout.size });
}
