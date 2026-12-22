import { safeFetch } from '@result/fetch';
import { Result } from 'better-result';
import { z } from 'zod';

import type { RegistryPackage } from '#/lib/package.ts';
import { resolveArchFamily } from '#/lib/platform.ts';
import { fetchSpkDigest } from '#/lib/spk/digest.ts';
// Package Center renders `thumbnail` in the browser, so any image URL works.
// Tailscale's own `PACKAGE_ICON.PNG` only exists inside the SPK and they
// publish no logo file to link to, hence this stand-in: the 3x3 dot grid their
// mark is built from.
import iconSvg from '#/packages/tailscale/icon.svg?raw';

const SPK_BASE_URL = 'https://pkgs.tailscale.com/stable/';

const PACKAGES_URL = `${SPK_BASE_URL}?mode=json`;

const USER_AGENT = 'syno-registry (Cloudflare Worker)';

/**
 * Architectures Tailscale publishes an SPK for, from
 * `release/dist/synology/targets.go`. Some are platforms Tailscale builds for
 * by name; the rest are arch families from `#/lib/platform.ts`.
 */
const TAILSCALE_ARCHS = new Set([
	'88f6281',
	'88f6282',
	'alpine',
	'armada370',
	'armada375',
	'armada38x',
	'armadaxp',
	'armv5',
	'armv7',
	'armv8',
	'comcerto2k',
	'hi3535',
	'i686',
	'monaco',
	'x86_64',
]);

/**
 * Resolves the Tailscale SPK architecture for a Synology-reported platform, or
 * `undefined` when Tailscale publishes no package for it.
 */
export function resolveTailscaleArch(platform: string): string | undefined {
	if (TAILSCALE_ARCHS.has(platform)) return platform;
	return resolveArchFamily(platform);
}

/**
 * Tailscale's release index. Only `SPKs` is modelled: a map of DSM major
 * version (`dsm6`, `dsm7`) to architecture to SPK filename. Every other key
 * describes a platform this registry does not serve.
 */
const TailscalePackagesSchema = z.object({
	SPKs: z.record(z.string(), z.record(z.string(), z.string())),
});

type SynologyPackageIndex = z.infer<typeof TailscalePackagesSchema>['SPKs'];

/** Parses `tailscale-x86_64-1.104.7-700104007-dsm7.spk` into `1.104.7` and `700104007`. */
const FILENAME_VERSION = /-(\d+(?:\.\d+)+)-(\d+)-dsm/;

/** Reads the Synology section of Tailscale's release index. */
async function fetchSynologyPackages(): Promise<Result<SynologyPackageIndex, Error>> {
	const result = await safeFetch(PACKAGES_URL, {
		headers: {
			Accept: 'application/json',
			'User-Agent': USER_AGENT,
		},
		schema: TailscalePackagesSchema,
		timeout: 10_000,
	});
	if (result.isErr())
		return Result.err(
			new Error(`Tailscale package index fetch failed: ${result.error.message}`, {
				cause: result.error,
			}),
		);

	return Result.ok(result.value.SPKs);
}

/**
 * Tailscale, from its own package registry. `link` points straight at
 * `pkgs.tailscale.com`, so downloads never pass through this Worker.
 */
export const tailscale: RegistryPackage = {
	icon: { body: iconSvg, filename: 'icon.svg', type: 'image/svg+xml' },
	id: 'tailscale',
	/**
	 * INFO fields Tailscale bakes into every Synology package, from
	 * `release/dist/synology/pkgs.go`. They are static across releases, so
	 * the catalog can carry them without opening the SPK.
	 */
	info: {
		desc: 'Connect all your devices using WireGuard, without the hassle.',
		distributor: 'Tailscale, Inc.',
		distributor_url: 'https://tailscale.com',
		dname: 'Tailscale',
		maintainer: 'Tailscale, Inc.',
		maintainer_url: 'https://github.com/tailscale/tailscale',
		package: 'Tailscale',
	},
	resolve: async (device, base) => {
		const arch = resolveTailscaleArch(device.platform);
		if (!arch) return Result.ok(undefined);

		const index = await fetchSynologyPackages();
		if (index.isErr()) return Result.err(index.error);

		const filename = index.value[`dsm${device.major}`]?.[arch];
		if (!filename) return Result.ok(undefined);

		const version = FILENAME_VERSION.exec(filename);
		if (!version)
			return Result.err(new Error(`Unrecognized SPK filename: ${filename}`));

		const link = `${SPK_BASE_URL}${filename}`;
		const digest = await fetchSpkDigest({
			cacheKey: `${base}/digest/${filename}`,
			url: link,
		});
		// Unlike Rex's, this `md5` only guards the transfer: Tailscale's
		// own registry is the source either way, so the package is still served.
		if (digest.isErr()) {
			console.warn('[syno-registry] Serving entry without a digest', {
				error: digest.error.message,
				filename,
			});
		}

		return Result.ok({
			link,
			version: `${version[1]}-${version[2]}`,
			...(digest.isOk() ? { digest: digest.value } : {}),
		});
	},
};
