import { Result } from 'better-result';

import type {
	Device,
	PackageInfo,
	PackageRelease,
	RegistryPackage,
} from '#/lib/package.ts';

/**
 * One entry of a Package Center catalog. Field names are the protocol's, so
 * they stay snake_case.
 *
 * `md5` and `size` are optional only as a fallback. When hashing the SPK
 * fails, an entry without them still installs but is not verified.
 */
export interface CatalogEntry extends PackageInfo {
	download_count: number;
	link: string;
	md5?: string;
	price: number;
	qinst: boolean;
	qstart: boolean;
	qupgrade: boolean;
	recent_download_count: number;
	size?: number;
	thumbnail: Array<string>;
	version: string;
}

export interface Catalog {
	packages: Array<CatalogEntry>;
}

/** The URL of a package's own routes on this Worker. */
function packageBase(origin: string, pkg: RegistryPackage): string {
	return `${origin}/${pkg.id}`;
}

function toEntry(
	pkg: RegistryPackage,
	release: PackageRelease,
	base: string,
): CatalogEntry {
	return {
		...pkg.info,
		// Package Center only renders counts above 1000, so zero hides them.
		download_count: 0,
		link: release.link,
		// No package here carries a license or install wizard, so DSM can
		// install, upgrade and start each without prompting.
		price: 0,
		qinst: true,
		qstart: true,
		qupgrade: true,
		recent_download_count: 0,
		thumbnail: [`${base}/${pkg.icon.filename}`],
		version: release.version,
		...release.digest,
	};
}

/**
 * Builds the catalog Package Center expects for one device: an entry for
 * every package in `packages` with a build that fits it, in list order.
 *
 * An `Ok` with no packages means nothing here fits this platform or DSM
 * version, which is the honest answer. An `Err` means an upstream could not
 * be read or understood, and fails the whole catalog.
 */
export async function buildCatalog(options: {
	device: Device;
	origin: string;
	packages: ReadonlyArray<RegistryPackage>;
}): Promise<Result<Catalog, Error>> {
	const releases = await Promise.all(
		options.packages.map(async (pkg) => {
			const base = packageBase(options.origin, pkg);
			const release = await pkg.resolve(options.device, base);
			return { base, pkg, release };
		}),
	);

	const packages: Array<CatalogEntry> = [];
	for (const { base, pkg, release } of releases) {
		if (release.isErr()) return Result.err(release.error);
		if (release.value) packages.push(toEntry(pkg, release.value, base));
	}

	return Result.ok({ packages });
}
