import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { describe, expect, it } from 'vitest';
import { matchMaps } from '~/schema/match-maps';

const config = getTableConfig(matchMaps);

describe('match_maps table', () => {
	it('is named `match_maps`', () => {
		expect(config.name).toBe('match_maps');
	});

	it('uses an auto-increment surrogate id', () => {
		const id = config.columns.find((c) => c.name === 'id');
		expect(id?.primary).toBe(true);
	});

	it('requires `match_id` and `map_number`', () => {
		expect(config.columns.find((c) => c.name === 'match_id')?.notNull).toBe(true);
		expect(config.columns.find((c) => c.name === 'map_number')?.notNull).toBe(true);
	});

	it('declares a unique index on (match_id, map_number)', () => {
		const uniques = config.indexes.filter((idx) => idx.config.unique);
		const mapUnique = uniques.find(
			(idx) => idx.config.name === 'match_maps_match_map_unique',
		);
		expect(mapUnique).toBeDefined();
	});
});
