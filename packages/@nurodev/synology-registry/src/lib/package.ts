import type { AnyTaggedError, Result } from 'better-result';

import type { ArchFamily } from '#/lib/platform.ts';

export interface Device {
	family: ArchFamily | null;
	major: number;
	platform: string;
}

export interface PackageIcon {
	body: string | Uint8Array<ArrayBuffer>;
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

export interface UpstreamRelease {
	/**
	 * The upstream URL of the `.spk`. Its content must never change, because the registry
	 * caches its digest for a year.
	 */
	url: string;
	version: string;
}

/**
 * A release whose `.spk` the registry builds and serves at `/<id>/<build>/<filename>`.
 */
export interface BuiltRelease {
	/**
	 * Names the exact bytes of the `.spk`, because the registry caches its digest for a
	 * year under its link.
	 */
	build: string;
	filename: string;
	open: () => Promise<Result<BuiltSpk, AnyTaggedError>>;
	version: string;
}

export interface BuiltSpk {
	body: ReadableStream<Uint8Array>;
	size: number;
}

interface PackageBase {
	icon: PackageIcon;
	id: string;
	info: PackageInfo;
}

/**
 * A package whose publisher serves its `.spk`. DSM downloads it from there.
 */
export interface UpstreamPackage extends PackageBase {
	/**
	 * Finds the build that fits a device. `Ok(null)` means the upstream has no build for
	 * it. An `Err` fails the whole catalog.
	 */
	findRelease: (
		device: Device,
	) => Promise<Result<UpstreamRelease | null, AnyTaggedError>>;
	source: 'upstream';
}

/**
 * A package whose publisher has no `.spk`. The registry builds one and serves it.
 */
export interface BuiltPackage extends PackageBase {
	/**
	 * Finds the build that fits a device. `Ok(null)` means no build fits it. An `Err`
	 * fails the whole catalog.
	 */
	findRelease: (device: Device) => Promise<Result<BuiltRelease | null, AnyTaggedError>>;
	/**
	 * Builds the `.spk` that a release names. `Ok(null)` means the release is not the
	 * current one, and its link no longer works.
	 */
	openSpk: (
		release: Pick<BuiltRelease, 'build' | 'filename'>,
	) => Promise<Result<BuiltSpk | null, AnyTaggedError>>;
	source: 'registry';
}

export type RegistryPackage = BuiltPackage | UpstreamPackage;
