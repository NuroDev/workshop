import { Result, TaggedError } from 'better-result';
import type { AnyTaggedError } from 'better-result';

import { getSpkDigest } from '#/lib/digest.ts';
import type { Device, PackageInfo, RegistryPackage } from '#/lib/package.ts';
import type { SpkDigest } from '#/schemas/spk-digest.ts';

/**
 * One package of a {@link Catalog}. The field names are the protocol's.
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

/**
 * The response Package Center expects from a package source.
 */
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
 * it, in the order of `packages`.
 *
 * One failed package fails the whole catalog. DSM reads a missing entry as a package that
 * no longer exists, so a partial catalog would hide the updates of an installed package.
 *
 * @param options The device, the origin of the request, and the packages to offer
 * @returns `Ok` with the catalog, or `Err` with the first package that failed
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

	const release = await pkg.findRelease(device);
	if (release.isErr()) return Result.err(release.error);
	if (release.value === null) return Result.ok(null);

	const { url, version } = release.value;
	const digest = await getSpkDigest({
		origin,
		packageId: pkg.id,
		url,
	});
	if (digest.isErr()) return Result.err(digest.error);

	return Result.ok({
		...pkg.info,
		...digest.value,
		// Package Center hides a count below 1000.
		download_count: 0,
		link: url,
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
