import type { UpstreamPackage } from '@nurodev/synology-registry';
import { safeFetch } from '@nurodev/workers-utils/fetch';
import { Result, TaggedError } from 'better-result';

import placeholderIcon from '#/packages/tailscale/icon.svg?raw';
import { PackageIndexSchema } from '#/packages/tailscale/schemas/package-index.schema.ts';

const BASE_URL = 'https://pkgs.tailscale.com/stable/';
const INDEX_TIMEOUT_MS = 10_000;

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

export const tailscale: UpstreamPackage = {
	findRelease: async (device) => {
		const index = await safeFetch(`${BASE_URL}?mode=json`, {
			headers: {
				Accept: 'application/json',
				'User-Agent': 'synology-registry (Cloudflare Worker)',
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
		body: placeholderIcon,
		contentType: 'image/svg+xml',
		filename: 'icon.svg',
	},
	id: 'tailscale',
	info: {
		desc: 'Connect all your devices using WireGuard, without the hassle.',
		distributor: 'Tailscale, Inc.',
		distributor_url: 'https://tailscale.com',
		dname: 'Tailscale',
		maintainer: 'Tailscale, Inc.',
		maintainer_url: 'https://github.com/tailscale/tailscale',
		package: 'Tailscale',
	},
	source: 'upstream',
};
