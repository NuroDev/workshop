import { createStorageDriverTests } from 'astro/content/storage-driver-tests';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import { createD1Driver } from '#/collection-storage/d1/driver.ts';

const instances: Array<Miniflare> = [];

afterEach(async () => {
	await Promise.all(instances.splice(0).map((mf) => mf.dispose()));
});

const tests = createStorageDriverTests(async () => {
	const mf = new Miniflare(
		convertV4MiniflareOptions({
			workers: [
				{
					d1Databases: ['COLLECTIONS'],
					modules: true,
					name: 'collection-storage',
					script: 'export default {}',
				},
			],
		}),
	);
	instances.push(mf);
	return createD1Driver(await mf.getD1Database('COLLECTIONS'));
});

describe('D1 collection storage driver', () => {
	it.each(tests)('$name', async ({ run }) => {
		await expect(run()).resolves.toBeUndefined();
	});
});
