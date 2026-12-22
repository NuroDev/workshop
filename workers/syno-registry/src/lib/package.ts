import type { AnyTaggedError, Result } from 'better-result';

import type { ArchFamily } from '#/lib/platform.ts';

/**
 * The NAS that asks for the catalog.
 */
export interface Device {
	/**
	 * The arch family of `platform`, or `null` for a platform in no family.
	 */
	family: ArchFamily | null;
	/**
	 * The DSM major version, such as `7`.
	 */
	major: number;
	/**
	 * The platform exactly as the NAS reports it, such as `apollolake`. It is untrusted
	 * input.
	 */
	platform: string;
}

/**
 * The image Package Center shows for a package, served at `/<id>/<filename>`.
 */
export interface PackageIcon {
	body: string;
	contentType: string;
	filename: string;
}

/**
 * What Package Center shows about a package. The field names are the protocol's.
 */
export interface PackageInfo {
	desc: string;
	distributor: string;
	distributor_url: string;
	dname: string;
	maintainer: string;
	maintainer_url: string;
	/**
	 * The name DSM installs the package under, the `package` field of its `INFO` file.
	 */
	package: string;
}

/**
 * The build of a package that fits one device.
 */
export interface PackageRelease {
	/**
	 * The upstream URL of the `.spk`. Its content must never change, because the registry
	 * caches its digest for a year.
	 */
	url: string;
	/**
	 * The DSM package version, such as `1.106.6-700106006`.
	 */
	version: string;
}

/**
 * One package the registry serves. A package knows only its upstream. The registry owns
 * the catalog entry, the digest, the caching and the icon route.
 */
export interface RegistryPackage {
	/**
	 * Finds the build that fits a device. `Ok(null)` means the upstream has no build for
	 * it. An `Err` fails the whole catalog.
	 */
	findRelease: (
		device: Device,
	) => Promise<Result<PackageRelease | null, AnyTaggedError>>;
	icon: PackageIcon;
	/**
	 * The path segment that the package's icon is served under.
	 */
	id: string;
	info: PackageInfo;
}
