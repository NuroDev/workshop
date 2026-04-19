import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { describe, expect, it } from 'vitest';
import { matches } from '~/schema/matches';

const config = getTableConfig(matches);

describe('matches table', () => {
	it('is named `matches`', () => {
		expect(config.name).toBe('matches');
	});

	it('has `id` as primary key', () => {
		const id = config.columns.find((c) => c.name === 'id');
		expect(id?.primary).toBe(true);
	});

	it('requires `url`', () => {
		const url = config.columns.find((c) => c.name === 'url');
		expect(url?.notNull).toBe(true);
	});

	it('has optional team1_id, team2_id, and event_id foreign keys', () => {
		for (const name of ['team1_id', 'team2_id', 'event_id']) {
			const col = config.columns.find((c) => c.name === name);
			expect(col).toBeDefined();
			expect(col?.notNull).toBe(false);
		}
	});

	it('records scoreTeam1/scoreTeam2 as optional integers', () => {
		const s1 = config.columns.find((c) => c.name === 'score_team1');
		const s2 = config.columns.find((c) => c.name === 'score_team2');
		expect(s1?.notNull).toBe(false);
		expect(s2?.notNull).toBe(false);
	});
});
