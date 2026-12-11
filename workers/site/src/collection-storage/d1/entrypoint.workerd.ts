import type { CollectionStorageDriverFactory } from 'astro';
import { env } from 'cloudflare:workers';

import { createD1Driver } from '#/collection-storage/d1/driver.ts';
import type { D1StorageConfig } from '#/collection-storage/d1/index.ts';

const createDriver: CollectionStorageDriverFactory<D1StorageConfig> = (config) => {
	if (!config) {
		throw new Error('The D1 collection storage driver needs a binding name.');
	}
	return createD1Driver(env[config.binding]);
};

export default createDriver;
