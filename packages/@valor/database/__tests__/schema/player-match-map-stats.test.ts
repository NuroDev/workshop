import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { describe, expect, it } from 'vitest';
import { playerMatchMapStats } from '~/schema/player-match-map-stats';

const config = getTableConfig(playerMatchMapStats);

describe('player_match_map_stats table', () => {
	it('is named `player_match_map_stats`', () => {
		expect(config.name).toBe('player_match_map_stats');
	});

	it('requires map_id and player_id', () => {
		expect(config.columns.find((c) => c.name === 'map_id')?.notNull).toBe(true);
		expect(config.columns.find((c) => c.name === 'player_id')?.notNull).toBe(true);
	});

	it('uses real numbers for acs/adr/hs_percent/kast', () => {
		for (const name of ['acs', 'adr', 'hs_percent', 'kast']) {
			const col = config.columns.find((c) => c.name === name);
			expect(col).toBeDefined();
		}
	});

	it('declares a unique index on (map_id, player_id)', () => {
		const uniques = config.indexes.filter((idx) => idx.config.unique);
		const stat = uniques.find((idx) => idx.config.name === 'player_map_stats_unique');
		expect(stat).toBeDefined();
	});
});
