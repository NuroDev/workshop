import { describe, it } from 'vite-plus/test';

import {
	UNIQUE_ITEMS,
	checkVersions,
	readIndexNames,
	startVersions,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';

describe('table that the schema names in another case', () => {
	it('keeps its index, and the check agrees', async ({ expect }) => {
		const versions = [
			UNIQUE_ITEMS,
			{
				Items: UNIQUE_ITEMS.items,
			},
		];

		await withStorage((storage) => {
			expect(startVersions(storage, versions).isOk()).toBe(true);
			expect(checkVersions(versions).isOk()).toBe(true);
			expect(readIndexNames(storage)).toEqual(['items__title__unique']);
		});
	});
});
