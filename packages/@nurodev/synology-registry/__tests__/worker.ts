import { safeFetch } from '@nurodev/workers-utils/fetch';
import { createLogger } from '@nurodev/workers-utils/logger';
import { Result } from 'better-result';
import { z } from 'zod';

import { createRegistry } from '#/index.ts';
import type { BuiltPackage, BuiltSpk, PackageInfo, UpstreamPackage } from '#/index.ts';

export const UPSTREAM_URL = 'https://upstream.test/';

export const BUILT_RELEASE_URL = 'https://built.test/release.json';

export const UPSTREAM_ICON = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';

export const BUILT_ICON = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

const ENCODER = new TextEncoder();

const UpstreamIndexSchema = z.object({
	version: z.string(),
});

const BuiltReleaseSchema = z.object({
	build: z.string(),
	version: z.string(),
});

/**
 * The bytes of the `.spk` that the built package serves for a version.
 */
export function encodeBuiltSpk(version: string): Uint8Array<ArrayBuffer> {
	return ENCODER.encode(`built ${version}`);
}

function createInfo(id: string): PackageInfo {
	return {
		desc: `The ${id} package`,
		distributor: id,
		distributor_url: `https://${id}.test`,
		dname: id,
		maintainer: id,
		maintainer_url: `https://${id}.test`,
		package: id,
	};
}

function openBuiltSpk(version: string): BuiltSpk {
	const bytes = encodeBuiltSpk(version);
	return {
		body: new Blob([bytes]).stream(),
		size: bytes.length,
	};
}

const upstream: UpstreamPackage = {
	findRelease: async (device) => {
		if (device.family !== 'x86_64') return Result.ok(null);

		const index = await safeFetch(`${UPSTREAM_URL}index.json`, {
			schema: UpstreamIndexSchema,
		});
		return index.map(({ version }) => ({
			url: `${UPSTREAM_URL}spk/upstream-${version}-dsm${device.major}.spk`,
			version: `${version}-${device.major}`,
		}));
	},
	icon: {
		body: UPSTREAM_ICON,
		contentType: 'image/svg+xml',
		filename: 'icon.svg',
	},
	id: 'upstream',
	info: createInfo('upstream'),
	source: 'upstream',
};

const built: BuiltPackage = {
	findRelease: async (device) => {
		if (device.major < 7) return Result.ok(null);

		const release = await safeFetch(BUILT_RELEASE_URL, {
			schema: BuiltReleaseSchema,
		});
		return release.map(({ build, version }) => ({
			build,
			filename: `built-${version}.spk`,
			open: async () => Result.ok(openBuiltSpk(version)),
			version,
		}));
	},
	icon: {
		body: BUILT_ICON,
		contentType: 'image/png',
		filename: 'icon.png',
	},
	id: 'built',
	info: createInfo('built'),
	openSpk: async ({ build, filename }) => {
		const release = await safeFetch(BUILT_RELEASE_URL, {
			schema: BuiltReleaseSchema,
		});
		return release.map((current) =>
			current.build === build && filename === `built-${current.version}.spk`
				? openBuiltSpk(current.version)
				: null,
		);
	},
	source: 'registry',
};

createLogger({
	category: 'synology-registry',
	loggers: {},
	lowestLevel: 'info',
});

export default createRegistry({
	packages: [upstream, built],
});
