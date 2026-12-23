import { safeFetch } from '@nurodev/workers-utils/fetch';
import type {
	HttpError,
	NetworkError,
	ParseError,
	TimeoutError,
	ValidationError,
} from '@nurodev/workers-utils/fetch';
import { Result, TaggedError } from 'better-result';

import { DOWNLOAD_TIMEOUT_MS, SpkReadError } from '#/lib/digest.ts';
import type { BuiltPackage, BuiltSpk, PackageInfo } from '#/lib/package.ts';
import type { ArchFamily } from '#/lib/platform.ts';
import smallIconUrl from '#/packages/rex/icon-64.png?inline';
import largeIconUrl from '#/packages/rex/icon-256.png?inline';
import { ReleaseSchema } from '#/packages/rex/schemas/release.schema.ts';
import type { Release } from '#/packages/rex/schemas/release.schema.ts';
import { fingerprintSpk, layoutSpk, streamSpk } from '#/packages/rex/spk.ts';
import type { SpkLayout } from '#/packages/rex/spk.ts';

const RELEASE_URL = 'https://blob.superlogical.com/api/releases/rex/stable';
const RELEASE_TIMEOUT_MS = 10_000;
const USER_AGENT = 'syno-registry (Cloudflare Worker)';

const PACKAGE_REVISION = 1;

// DSM caps each number in a package version at 2^31 - 1.
const MAX_VERSION_NUMBER = 2 ** 31 - 1;

const REX_LINUX_ARCHS = {
	armv8: 'arm64',
	x86_64: 'amd64',
} as const satisfies Partial<Record<ArchFamily, string>>;

type RexFamily = keyof typeof REX_LINUX_ARCHS;

const SPK_FILENAME = /^rex-(?<family>\w+)-[\d.]+-\d+\.spk$/u;

const INFO: PackageInfo = {
	desc: 'The multiplexer for all work. Puts the rex and rex-open commands on the PATH and keeps them up to date. It does not start a Rex server.',
	distributor: 'NuroDev',
	distributor_url: 'https://nuro.dev',
	dname: 'Rex',
	maintainer: 'Superlogical',
	maintainer_url: 'https://www.superlogical.com/rex',
	package: 'rex',
};

const ICONS = {
	large: decodeDataUrl(largeIconUrl),
	small: decodeDataUrl(smallIconUrl),
};

class RexVersionError extends TaggedError('RexVersionError')<{
	message: string;
	version: string;
}> {
	constructor(args: { version: string }) {
		super({
			message: `Found no DSM version for Rex ${args.version}`,
			version: args.version,
		});
	}
}

export const rex: BuiltPackage = {
	findRelease: async (device) => {
		if (device.major < 7 || !isRexFamily(device.family)) return Result.ok(null);
		const family = device.family;

		const release = await fetchRelease();
		if (release.isErr()) return Result.err(release.error);

		const spk = await planSpk(release.value, family);
		if (spk.isErr()) return Result.err(spk.error);
		if (spk.value === null) return Result.ok(null);

		const { build, filename, layout, version } = spk.value;
		return Result.ok({
			build,
			filename,
			open: async () => openLayout(layout, DOWNLOAD_TIMEOUT_MS),
			version,
		});
	},
	icon: {
		body: ICONS.large,
		contentType: 'image/png',
		filename: 'icon.png',
	},
	id: 'rex',
	info: INFO,
	openSpk: async ({ build, filename }) => {
		const family = SPK_FILENAME.exec(filename)?.groups?.family;
		if (!isRexFamily(family)) return Result.ok(null);

		const release = await fetchRelease();
		if (release.isErr()) return Result.err(release.error);

		const spk = await planSpk(release.value, family);
		if (spk.isErr()) return Result.err(spk.error);
		if (spk.value?.build !== build || spk.value.filename !== filename) {
			return Result.ok(null);
		}

		return openLayout(spk.value.layout);
	},
	source: 'registry',
};

async function fetchRelease(): Promise<
	Result<
		Release,
		HttpError | NetworkError | ParseError | TimeoutError | ValidationError
	>
> {
	return safeFetch(RELEASE_URL, {
		headers: {
			Accept: 'application/json',
			'User-Agent': USER_AGENT,
		},
		schema: ReleaseSchema,
		timeout: RELEASE_TIMEOUT_MS,
	});
}

async function openLayout(
	layout: SpkLayout,
	timeout?: number,
): Promise<Result<BuiltSpk, HttpError | NetworkError | SpkReadError | TimeoutError>> {
	const artifact = await safeFetch(layout.artifact.downloadUrl, {
		headers: {
			'User-Agent': USER_AGENT,
		},
		timeout,
	});
	if (artifact.isErr()) return Result.err(artifact.error);

	const { body } = artifact.value;
	if (!body)
		return Result.err(
			new SpkReadError({
				cause: 'empty response',
				url: layout.artifact.downloadUrl,
			}),
		);

	return Result.ok({
		body: streamSpk(layout, body),
		size: layout.size,
	});
}

async function planSpk(
	release: Release,
	family: RexFamily,
): Promise<
	Result<
		{
			build: string;
			filename: string;
			layout: SpkLayout;
			version: string;
		} | null,
		RexVersionError
	>
> {
	const version = toDsmVersion(release.version);
	if (version.isErr()) return Result.err(version.error);

	const artifact = release.artifacts.find(
		({ filename }) => filename === `rex-linux-${REX_LINUX_ARCHS[family]}.tar.gz`,
	);
	if (!artifact) return Result.ok(null);

	const layout = layoutSpk({
		arch: family,
		artifact,
		createdAt: new Date(release.createdAt),
		icons: ICONS,
		info: INFO,
		version: version.value,
	});

	return Result.ok({
		build: await fingerprintSpk(layout),
		filename: `rex-${family}-${version.value}.spk`,
		layout,
		version: version.value,
	});
}

function toDsmVersion(version: string): Result<string, RexVersionError> {
	const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
	const build = ((major * 1_000 + minor) * 1_000 + patch) * 100 + PACKAGE_REVISION;
	if (minor >= 1_000 || patch >= 1_000 || build > MAX_VERSION_NUMBER)
		return Result.err(
			new RexVersionError({
				version,
			}),
		);

	return Result.ok(`${version}-${build}`);
}

function isRexFamily(family: string | null | undefined): family is RexFamily {
	return (
		family !== null && family !== undefined && Object.hasOwn(REX_LINUX_ARCHS, family)
	);
}

function decodeDataUrl(url: string): Uint8Array<ArrayBuffer> {
	return Uint8Array.fromBase64(url.slice(url.indexOf(',') + 1));
}
