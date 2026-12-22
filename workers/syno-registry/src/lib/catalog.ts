import { Result } from 'better-result';

import { resolveTailscaleArch } from '#/lib/arch.ts';
import { buildRexEntry } from '#/lib/rex.ts';
import { fetchSpkDigest } from '#/lib/spk.ts';
import { fetchSynologyPackages, SPK_BASE_URL } from '#/lib/tailscale.ts';

/**
 * INFO fields Tailscale bakes into every Synology package, from
 * `release/dist/synology/pkgs.go`. They are static across releases, so the
 * catalog can carry them without opening the SPK.
 */
const PACKAGE_INFO = {
	desc: 'Connect all your devices using WireGuard, without the hassle.',
	distributor: 'Tailscale, Inc.',
	distributor_url: 'https://tailscale.com',
	dname: 'Tailscale',
	maintainer: 'Tailscale, Inc.',
	maintainer_url: 'https://github.com/tailscale/tailscale',
	package: 'Tailscale',
} as const;

/** Parses `tailscale-x86_64-1.104.7-700104007-dsm7.spk` into `1.104.7` and `700104007`. */
const FILENAME_VERSION = /-(\d+(?:\.\d+)+)-(\d+)-dsm/;

/**
 * One entry of a Package Center catalog. Field names are the protocol's, so
 * they stay snake_case.
 *
 * `md5` and `size` are optional only as a fallback. When hashing the SPK
 * fails, an entry without them still installs but is not verified.
 */
export interface CatalogEntry {
	desc: string;
	distributor: string;
	distributor_url: string;
	dname: string;
	download_count: number;
	link: string;
	maintainer: string;
	maintainer_url: string;
	md5?: string;
	package: string;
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

interface CatalogOptions {
	major: number;
	origin: string;
	platform: string;
}

/**
 * Builds Tailscale's entry for one device, or `undefined` when Tailscale ships
 * nothing for its platform or DSM version.
 */
async function buildTailscaleEntry(
	options: CatalogOptions,
): Promise<Result<CatalogEntry | undefined, Error>> {
	const arch = resolveTailscaleArch(options.platform);
	if (!arch) return Result.ok(undefined);

	const index = await fetchSynologyPackages();
	if (index.isErr()) return Result.err(index.error);

	const filename = index.value[`dsm${options.major}`]?.[arch];
	if (!filename) return Result.ok(undefined);

	const version = FILENAME_VERSION.exec(filename);
	if (!version) return Result.err(new Error(`Unrecognized SPK filename: ${filename}`));

	const link = `${SPK_BASE_URL}${filename}`;
	const digest = await fetchSpkDigest({
		cacheKey: `${options.origin}/digest/${filename}`,
		url: link,
	});
	if (digest.isErr()) {
		console.warn('[syno-registry] Serving entry without a digest', {
			error: digest.error.message,
			filename,
		});
	}

	return Result.ok({
		...PACKAGE_INFO,
		// Package Center only renders counts above 1000, so zero hides them.
		download_count: 0,
		link,
		// Tailscale's packages carry no license or install wizard, so DSM
		// can install, upgrade and start them without prompting.
		price: 0,
		qinst: true,
		qstart: true,
		qupgrade: true,
		recent_download_count: 0,
		// Served by this Worker's own `/icon.svg` route.
		thumbnail: [`${options.origin}/icon.svg`],
		version: `${version[1]}-${version[2]}`,
		...(digest.isOk() ? digest.value : {}),
	});
}

/**
 * Builds the catalog Package Center expects for one device: every package
 * this registry serves that has a build for it.
 *
 * An `Ok` with no packages means nothing here fits this platform or DSM
 * version, which is the honest answer. An `Err` means an upstream index
 * could not be read or understood. The whole catalog fails then, since a
 * catalog that leaves a package out tells DSM the package no longer exists.
 */
export async function buildCatalog(
	options: CatalogOptions,
): Promise<Result<Catalog, Error>> {
	const entries = await Promise.all([
		buildTailscaleEntry(options),
		buildRexEntry(options),
	]);

	const packages: Array<CatalogEntry> = [];
	for (const entry of entries) {
		if (entry.isErr()) return Result.err(entry.error);
		if (entry.value) packages.push(entry.value);
	}

	return Result.ok({ packages });
}
