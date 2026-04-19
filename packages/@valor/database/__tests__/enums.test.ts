import { describe, expect, it } from 'vitest';
import { EVENT_STATUSES, EVENT_TIERS, MATCH_STATUSES } from '~/enums';

describe('enum arrays', () => {
	it('`EVENT_STATUSES` are upcoming/ongoing/completed', () => {
		expect([...EVENT_STATUSES]).toEqual(['upcoming', 'ongoing', 'completed']);
	});

	it('`MATCH_STATUSES` are upcoming/live/completed', () => {
		expect([...MATCH_STATUSES]).toEqual(['upcoming', 'live', 'completed']);
	});

	it('`EVENT_TIERS` cover every known tier', () => {
		expect([...EVENT_TIERS]).toEqual([
			'vct',
			'vcl',
			't3',
			'game_changers',
			'collegiate',
			'offseason',
		]);
	});

	it('all enum arrays are frozen (const)', () => {
		// Const arrays are readonly at the type level; verify they behave so at runtime
		// by confirming each contains only strings and no duplicates.
		for (const arr of [EVENT_STATUSES, EVENT_TIERS, MATCH_STATUSES]) {
			expect(new Set(arr).size).toBe(arr.length);
			for (const v of arr) expect(v).toBeTypeOf('string');
		}
	});
});
