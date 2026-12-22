import { safeFetch } from '@nurodev/workers-utils/fetch';
import { Result, TaggedError } from 'better-result';

import type { RegistryPackage } from '#/lib/package.ts';
// Tailscale publishes no logo file, so this is a stand-in: the dot grid of its mark.
import icon from '#/packages/tailscale/icon.svg?raw';
import { PackageIndexSchema } from '#/packages/tailscale/schemas/package-index.ts';

const BASE_URL = 'https://pkgs.tailscale.com/stable/';
const INDEX_TIMEOUT_MS = 10_000;

// Matches `1.106.6-700106006` in `tailscale-x86_64-1.106.6-700106006-dsm7.spk`.
const SPK_FILENAME = /^tailscale-\w+-(?<version>\d+(?:\.\d+)+-\d+)-dsm\d+\.spk$/u;

class SpkFilenameError extends TaggedError('SpkFilenameError')<{
	filename: string;
	message: string;
}> {
	constructor(args: { filename: string }) {
		super({
			filename: args.filename,
			message: `Found no version in the Tailscale filename ${args.filename}`,
		});
	}
}

/**
 * Tailscale, from the stable channel of its own package server.
 */
export const tailscale: RegistryPackage = {
	findRelease: async (device) => {
		const index = await safeFetch(`${BASE_URL}?mode=json`, {
			headers: {
				Accept: 'application/json',
				'User-Agent': 'syno-registry (Cloudflare Worker)',
			},
			schema: PackageIndexSchema,
			timeout: INDEX_TIMEOUT_MS,
		});
		if (index.isErr()) return Result.err(index.error);

		// Tailscale builds for some platforms by name, and for the rest by family.
		const filenames = index.value.SPKs.get(`dsm${device.major}`);
		const filename =
			filenames?.get(device.platform) ?? filenames?.get(device.family ?? '');
		if (filename === undefined) return Result.ok(null);

		const version = SPK_FILENAME.exec(filename)?.groups?.version;
		if (version === undefined)
			return Result.err(
				new SpkFilenameError({
					filename,
				}),
			);

		return Result.ok({
			url: `${BASE_URL}${filename}`,
			version,
		});
	},
	icon: {
		body: icon,
		contentType: 'image/svg+xml',
		filename: 'icon.svg',
	},
	id: 'tailscale',
	// The `INFO` fields of every Tailscale `.spk`, from `release/dist/synology/pkgs.go` in
	// tailscale/tailscale.
	info: {
		desc: 'Connect all your devices using WireGuard, without the hassle.',
		distributor: 'Tailscale, Inc.',
		distributor_url: 'https://tailscale.com',
		dname: 'Tailscale',
		maintainer: 'Tailscale, Inc.',
		maintainer_url: 'https://github.com/tailscale/tailscale',
		package: 'Tailscale',
	},
};
