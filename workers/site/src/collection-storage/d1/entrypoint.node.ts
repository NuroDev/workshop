import type { CollectionStorageDriverFactory } from 'astro';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

import { createD1Driver } from '#/collection-storage/d1/driver.ts';
import type { D1StorageConfig } from '#/collection-storage/d1/index.ts';

/**
 * Opens the binding's local D1 database, the one `astro dev` and `astro preview` serve in
 * workerd, so the snapshots written while syncing in Node are read back at runtime.
 */
const createDriver: CollectionStorageDriverFactory<D1StorageConfig> = async (config) => {
	if (!config) {
		throw new Error('The D1 collection storage driver needs a binding name.');
	}
	const mf = new Miniflare(
		convertV4MiniflareOptions({
			resourcePersistencePath: '.cloudflare/state/v3',
			workers: [
				{
					d1Databases: { [config.binding]: config.databaseId },
					modules: true,
					name: 'collection-storage',
					script: 'export default {}',
				},
			],
		}),
	);
	return createD1Driver(await mf.getD1Database(config.binding));
};

export default createDriver;
