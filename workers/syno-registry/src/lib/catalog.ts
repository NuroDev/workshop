import { Result, TaggedError } from 'better-result';
import type { AnyTaggedError } from 'better-result';

import { fetchSpk, getSpkDigest } from '#/lib/digest.ts';
import type { Device, PackageInfo, RegistryPackage } from '#/lib/package.ts';
import type { SpkDigest } from '#/schemas/spk-digest.schema.ts';

/**
 * The field names are the protocol's.
 */
export interface CatalogEntry extends PackageInfo, SpkDigest {
	download_count: number;
	link: string;
	price: number;
	qinst: boolean;
	qstart: boolean;
	qupgrade: boolean;
	recent_download_count: number;
	thumbnail: Array<string>;
	version: string;
}

export interface Catalog {
	packages: Array<CatalogEntry>;
}

/**
 * A package could not say which build fits the device, or its `.spk` could not be hashed.
 */
export class CatalogError extends TaggedError('CatalogError')<{
	cause: AnyTaggedError;
	message: string;
	packageId: string;
}> {
	constructor(args: { cause: AnyTaggedError; packageId: string }) {
		super({
			cause: args.cause,
			message: args.cause.message,
			packageId: args.packageId,
		});
	}
}

/**
 * Builds the catalog for one device, with an entry for each package that has a build for
 * it.
 */
export async function buildCatalog(options: {
	device: Device;
	origin: string;
	packages: ReadonlyArray<RegistryPackage>;
}): Promise<Result<Catalog, CatalogError>> {
	const { device, origin, packages } = options;

	const entries = await Result.allAsync(
		packages.map(async (pkg) => {
			const entry = await buildEntry({
				device,
				origin,
				pkg,
			});
			return entry.mapError(
				(cause) =>
					new CatalogError({
						cause,
						packageId: pkg.id,
					}),
			);
		}),
	);

	return entries.map((built) => ({
		packages: built.filter((entry) => entry !== null),
	}));
}

async function buildEntry(options: {
	device: Device;
	origin: string;
	pkg: RegistryPackage;
}): Promise<Result<CatalogEntry | null, AnyTaggedError>> {
	const { device, origin, pkg } = options;

	const spk = await findSpk({
		device,
		origin,
		pkg,
	});
	if (spk.isErr()) return Result.err(spk.error);
	if (spk.value === null) return Result.ok(null);

	const { link, openSpk, version } = spk.value;
	const digest = await getSpkDigest({
		link,
		openSpk,
		origin,
		packageId: pkg.id,
	});
	if (digest.isErr()) return Result.err(digest.error);

	return Result.ok({
		...pkg.info,
		...digest.value,
		// Package Center hides a count below 1000.
		download_count: 0,
		link,
		price: 0,
		// DSM installs, starts and upgrades the package without a wizard.
		qinst: true,
		qstart: true,
		qupgrade: true,
		recent_download_count: 0,
		thumbnail: [`${origin}/${pkg.id}/${pkg.icon.filename}`],
		version,
	});
}

async function findSpk(options: {
	device: Device;
	origin: string;
	pkg: RegistryPackage;
}): Promise<
	Result<
		{
			link: string;
			openSpk: () => Promise<
				Result<ReadableStream<Uint8Array> | null, AnyTaggedError>
			>;
			version: string;
		} | null,
		AnyTaggedError
	>
> {
	const { device, origin, pkg } = options;

	if (pkg.source === 'upstream') {
		const release = await pkg.findRelease(device);
		return release.map((found) =>
			found
				? {
						link: found.url,
						openSpk: async () => fetchSpk(found.url),
						version: found.version,
					}
				: null,
		);
	}

	const release = await pkg.findRelease(device);
	return release.map((found) =>
		found
			? {
					link: `${origin}/${pkg.id}/${found.build}/${found.filename}`,
					openSpk: async () => (await found.open()).map((spk) => spk.body),
					version: found.version,
				}
			: null,
	);
}
