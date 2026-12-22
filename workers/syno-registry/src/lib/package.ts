import type { AnyTaggedError, Result } from 'better-result';

import type { ArchFamily } from '#/lib/platform.ts';

export interface Device {
	family: ArchFamily | null;
	major: number;
	platform: string;
}

export interface PackageIcon {
	body: string;
	contentType: string;
	filename: string;
}

/**
 * The field names are the protocol's.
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

export interface PackageRelease {
	/**
	 * The upstream URL of the `.spk`. Its content must never change, because the registry
	 * caches its digest for a year.
	 */
	url: string;
	version: string;
}

export interface RegistryPackage {
	/**
	 * Finds the build that fits a device. `Ok(null)` means the upstream has no build for
	 * it. An `Err` fails the whole catalog.
	 */
	findRelease: (
		device: Device,
	) => Promise<Result<PackageRelease | null, AnyTaggedError>>;
	icon: PackageIcon;
	id: string;
	info: PackageInfo;
}
