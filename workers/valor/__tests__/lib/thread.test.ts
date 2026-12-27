import type { Match } from '@nurodev/vlr-gg/parser';
import { describe, it } from 'vite-plus/test';

import { buildThreadName, listThreadTags } from '#/lib/thread.ts';
import { buildMatch } from '#/tests/helpers/match.ts';

function buildMatchOfEvent(name: string | null, series: string | null = null): Match {
	return buildMatch({
		event: {
			id: 1,
			logo: null,
			name,
			series,
		},
	});
}

describe('the name of a thread', () => {
	it('has the teams, the event and the stage', ({ expect }) => {
		const match = buildMatchOfEvent('VCT 2027: Pacific Kickoff', 'Upper Round 1');
		expect(buildThreadName(match)).toBe(
			'Gen.G vs T1 | VCT 2027: Pacific Kickoff | Upper Round 1',
		);
	});

	it('leaves out what the page does not show', ({ expect }) => {
		expect(buildThreadName(buildMatchOfEvent(null))).toBe('Gen.G vs T1');
	});

	it('is cut to the 100 characters that Discord allows', ({ expect }) => {
		const name = buildThreadName(buildMatchOfEvent('x'.repeat(100)));
		expect(name).toHaveLength(100);
		expect(name.endsWith('x…')).toBe(true);
	});
});

describe('the tags of a thread', () => {
	it.for([
		{
			event: 'VCT 2027: Pacific Kickoff',
			tags: ['Pacific', 'Kickoff', 'VCT'],
		},
		{
			event: 'VCT 2027: Americas Kickoff',
			tags: ['Americas', 'Kickoff', 'VCT'],
		},
		{
			event: 'VCT 2027: America Kickoff - Brazil Open Qualifier',
			tags: ['Americas', 'Kickoff', 'VCT'],
		},
		{
			event: 'VCT 2027: China Kickoff',
			tags: ['China', 'Kickoff', 'VCT'],
		},
		{
			event: 'VCT 2026: EMEA Stage 1',
			tags: ['EMEA', 'Stage', 'VCT'],
		},
		{
			event: 'Valorant Masters London 2027',
			tags: ['International', 'Masters', 'VCT'],
		},
		{
			event: 'Valorant Champions 2027',
			tags: ['International', 'Champions', 'VCT'],
		},
		{
			event: 'Esports World Cup',
			tags: ['VCT'],
		},
		{
			event: null,
			tags: ['VCT'],
		},
	])('of $event are $tags', ({ event, tags }, { expect }) => {
		expect(listThreadTags(buildMatchOfEvent(event), null)).toEqual(tags);
	});

	it.for([
		{
			status: 'live',
			tag: 'Live',
		},
		{
			status: 'completed',
			tag: 'Completed',
		},
		{
			status: 'forfeited',
			tag: 'Forfeited',
		},
	] as const)(
		'have $tag for a match that is $status',
		({ status, tag }, { expect }) => {
			expect(listThreadTags(buildMatchOfEvent(null), status)).toEqual(['VCT', tag]);
		},
	);

	it('have no status for a cancelled match', ({ expect }) => {
		expect(listThreadTags(buildMatchOfEvent(null), 'cancelled')).toEqual(['VCT']);
	});
});
