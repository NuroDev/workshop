import { Result } from 'better-result';
import { describe, expect, it } from 'vite-plus/test';

import { buildCatalog } from '#/lib/catalog.ts';
import type { Device, RegistryPackage } from '#/lib/package.ts';
import { PACKAGES } from '#/packages/index.ts';

const ORIGIN = 'https://registry.test';

const DEVICE: Device = { major: 7, platform: 'v1000' };

/** A package whose `resolve` answers with `result` and records what it was asked. */
function fakePackage(
	id: string,
	result: Awaited<ReturnType<RegistryPackage['resolve']>>,
	calls: Array<{ base: string; device: Device }> = [],
): RegistryPackage {
	return {
		icon: { body: '<svg/>', filename: 'icon.svg', type: 'image/svg+xml' },
		id,
		info: {
			desc: `${id} description`,
			distributor: 'Distributor',
			distributor_url: 'https://distributor.test',
			dname: id.toUpperCase(),
			maintainer: 'Maintainer',
			maintainer_url: 'https://maintainer.test',
			package: id,
		},
		resolve: async (device, base) => {
			calls.push({ base, device });
			return result;
		},
	};
}

describe('buildCatalog', () => {
	it('fills each entry from its package description and release', async () => {
		const calls: Array<{ base: string; device: Device }> = [];
		const catalog = await buildCatalog({
			device: DEVICE,
			origin: ORIGIN,
			packages: [
				fakePackage(
					'alpha',
					Result.ok({
						digest: { md5: 'abc', size: 3 },
						link: 'https://alpha.test/alpha.spk',
						version: '1.0-1',
					}),
					calls,
				),
			],
		});

		expect(calls).toEqual([{ base: `${ORIGIN}/alpha`, device: DEVICE }]);
		expect(catalog.isOk() && catalog.value).toEqual({
			packages: [
				{
					desc: 'alpha description',
					distributor: 'Distributor',
					distributor_url: 'https://distributor.test',
					dname: 'ALPHA',
					download_count: 0,
					link: 'https://alpha.test/alpha.spk',
					maintainer: 'Maintainer',
					maintainer_url: 'https://maintainer.test',
					md5: 'abc',
					package: 'alpha',
					price: 0,
					qinst: true,
					qstart: true,
					qupgrade: true,
					recent_download_count: 0,
					size: 3,
					thumbnail: [`${ORIGIN}/alpha/icon.svg`],
					version: '1.0-1',
				},
			],
		});
	});

	it('keeps list order and leaves out packages with no build for the device', async () => {
		const release = Result.ok({ link: 'https://x.test/x.spk', version: '1-1' });
		const catalog = await buildCatalog({
			device: DEVICE,
			origin: ORIGIN,
			packages: [
				fakePackage('first', release),
				fakePackage('none', Result.ok(undefined)),
				fakePackage('last', release),
			],
		});

		expect(
			catalog.isOk() && catalog.value.packages.map((entry) => entry.package),
		).toEqual(['first', 'last']);
		expect(catalog.isOk() && catalog.value.packages[0]).not.toHaveProperty('md5');
	});

	it('fails the whole catalog when any package fails', async () => {
		const catalog = await buildCatalog({
			device: DEVICE,
			origin: ORIGIN,
			packages: [
				fakePackage(
					'fine',
					Result.ok({ link: 'https://x.test/x.spk', version: '1-1' }),
				),
				fakePackage('broken', Result.err(new Error('upstream down'))),
			],
		});

		expect(catalog.isErr() && catalog.error.message).toBe('upstream down');
	});
});

describe('PACKAGES', () => {
	it('gives every package its own id and DSM identity', () => {
		const ids = PACKAGES.map((pkg) => pkg.id);
		const names = PACKAGES.map((pkg) => pkg.info.package);
		expect(new Set(ids).size).toBe(ids.length);
		expect(new Set(names).size).toBe(names.length);
		for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
	});
});
