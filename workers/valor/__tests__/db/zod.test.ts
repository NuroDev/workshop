import { describe, expect, it } from 'vitest';
import {
	InsertEventSchema,
	InsertMatchSchema,
	InsertPlayerMatchMapStatsSchema,
	InsertTeamSchema,
	SelectMatchSchema,
} from '~/db/zod';

describe('InsertTeamSchema', () => {
	it('accepts a valid team insert', () => {
		expect(() =>
			InsertTeamSchema.parse({
				id: 1,
				logo: 'https://example.com/logo.png',
				name: 'Sentinels',
			}),
		).not.toThrow();
	});

	it('rejects non-positive ids', () => {
		expect(() =>
			InsertTeamSchema.parse({
				id: 0,
				logo: 'https://example.com/logo.png',
				name: 'Sentinels',
			}),
		).toThrow();
		expect(() =>
			InsertTeamSchema.parse({
				id: -1,
				logo: 'https://example.com/logo.png',
				name: 'Sentinels',
			}),
		).toThrow();
	});

	it('rejects empty names', () => {
		expect(() =>
			InsertTeamSchema.parse({
				id: 1,
				logo: 'https://example.com/logo.png',
				name: '',
			}),
		).toThrow();
	});

	it('rejects invalid logo URLs', () => {
		expect(() =>
			InsertTeamSchema.parse({
				id: 1,
				logo: 'not a url',
				name: 'Sentinels',
			}),
		).toThrow();
	});
});

describe('InsertEventSchema', () => {
	it('accepts a valid event with enum status', () => {
		expect(() =>
			InsertEventSchema.parse({
				id: 100,
				logo: 'https://example.com/logo.png',
				status: 'completed',
				title: 'Masters',
				url: '/event/100',
			}),
		).not.toThrow();
	});

	it('rejects an unknown status', () => {
		expect(() =>
			InsertEventSchema.parse({
				id: 100,
				logo: 'https://example.com/logo.png',
				status: 'in-progress' as 'upcoming',
				title: 'Masters',
				url: '/event/100',
			}),
		).toThrow();
	});
});

describe('InsertMatchSchema', () => {
	it('accepts a minimal valid match', () => {
		expect(() =>
			InsertMatchSchema.parse({
				id: 1,
				url: '/match/1',
			}),
		).not.toThrow();
	});

	it('rejects when url is empty', () => {
		expect(() => InsertMatchSchema.parse({ id: 1, url: '' })).toThrow();
	});
});

describe('InsertPlayerMatchMapStatsSchema', () => {
	it('clamps kast/hsPercent to 0-100', () => {
		expect(() =>
			InsertPlayerMatchMapStatsSchema.parse({
				hsPercent: 150,
				kast: 50,
				mapId: 1,
				playerId: 1,
			}),
		).toThrow();

		expect(() =>
			InsertPlayerMatchMapStatsSchema.parse({
				hsPercent: 50,
				kast: -1,
				mapId: 1,
				playerId: 1,
			}),
		).toThrow();
	});

	it('accepts valid boundary values', () => {
		expect(() =>
			InsertPlayerMatchMapStatsSchema.parse({
				hsPercent: 0,
				kast: 100,
				mapId: 1,
				playerId: 1,
			}),
		).not.toThrow();
	});
});

describe('SelectMatchSchema', () => {
	it('omits createdAt/updatedAt from the select output shape', () => {
		const shape = SelectMatchSchema.shape;
		expect('createdAt' in shape).toBe(false);
		expect('updatedAt' in shape).toBe(false);
		expect('id' in shape).toBe(true);
	});
});
