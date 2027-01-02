import { describe, it } from 'vite-plus/test';

import type { Schema } from '#/durable-orm.ts';
import {
	checkVersions,
	readColumnNames,
	startVersions,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

describe('optional primary key', () => {
	const isOptional: Record<string, true> = {
		optional: true,
	};
	const schema: Schema = {
		drafts: {
			draftId: {
				primaryKey: true,
				type: 'number',
				...isOptional,
			},
		},
	};

	it('is blocked in the object and in the check, and creates nothing', async ({
		expect,
	}) => {
		const blocked = [
			{
				column: 'draft_id',
				reason: expect.stringContaining('both `optional` and the primary key'),
				table: 'drafts',
			},
		];

		await withStorage((storage) => {
			expect(getError(startVersions(storage, [schema]))?.blocked).toEqual(blocked);
			expect(getError(checkVersions([schema]))?.blocked).toEqual(blocked);
			expect(readColumnNames(storage, 'drafts')).toEqual([]);
		});
	});
});
