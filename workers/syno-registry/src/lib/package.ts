import type { Result } from 'better-result';

import type { SpkDigest } from '#/lib/spk/digest.ts';

/** The NAS asking for a catalog. */
export interface Device {
	/** The DSM major version, such as 7. */
	major: number;
	/** The NAS platform, such as `apollolake`. See `#/lib/platform.ts`. */
	platform: string;
}

/**
 * The metadata Package Center shows for a package. Field names are the
 * protocol's, so they stay snake_case.
 */
export interface PackageInfo {
	desc: string;
	distributor: string;
	distributor_url: string;
	dname: string;
	maintainer: string;
	maintainer_url: string;
	/** The package's identity on DSM, and the `package` field in its `INFO`. */
	package: string;
}

/** The build of a package that fits one device. */
export interface PackageRelease {
	/**
	 * The `md5` and `size` Package Center verifies the download against. Leave
	 * it out only when the package could not be hashed: DSM then installs the
	 * download unverified.
	 */
	digest?: SpkDigest;
	/** Where DSM downloads the `.spk`. */
	link: string;
	/** The DSM package version, such as `1.0.1-10000011`. */
	version: string;
}

/** The catalog thumbnail, served by this Worker at `/<id>/<filename>`. */
export type PackageIcon =
	| { body: string; filename: 'icon.svg'; type: 'image/svg+xml' }
	| { body: Uint8Array<ArrayBuffer>; filename: 'icon.png'; type: 'image/png' };

/** An `.spk` this Worker builds and streams itself. */
export interface SpkDownload {
	body: ReadableStream<Uint8Array>;
	size: number;
}

/**
 * One package this registry serves. Each lives in `#/packages/<id>/` and is
 * listed once in `#/packages/index.ts`. The catalog, its shared fields, the
 * icon route and the download route all come from this description.
 */
export interface RegistryPackage {
	/**
	 * Builds the `.spk` a `link` under `/<id>/<release>/<filename>` names,
	 * for a package with no upstream `.spk`. `undefined` answers `404`.
	 */
	download?: (path: {
		filename: string;
		release: string;
	}) => Promise<Result<SpkDownload | undefined, Error>>;
	icon: PackageIcon;
	/** The package's path segment on this Worker. */
	id: string;
	info: PackageInfo;
	/**
	 * Finds the build that fits `device`. `base` is this package's URL on
	 * the Worker (`https://<host>/<id>`), for its own links and cache keys.
	 *
	 * Return `undefined` when nothing fits the device, and an `Err` when the
	 * upstream could not be read or understood. Every `Err` fails the whole
	 * catalog: a catalog that leaves an installed package out tells DSM the
	 * package no longer exists.
	 */
	resolve: (
		device: Device,
		base: string,
	) => Promise<Result<PackageRelease | undefined, Error>>;
}
