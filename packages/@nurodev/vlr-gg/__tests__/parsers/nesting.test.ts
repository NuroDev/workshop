import { DomHandler } from 'domhandler';
import { findAll } from 'domutils';
import { describe, it, vi } from 'vite-plus/test';

import { parseEvent, parseEvents, parseMatch, parseMatches } from '#/parser.ts';

const MATCH_HEADER = `
	<div class="match-header">
		<a class="match-header-link mod-1" href="/team/1/a"><div class="wf-title-med">A</div></a>
		<a class="match-header-link mod-2" href="/team/2/b"><div class="wf-title-med">B</div></a>`;

// The parser of HTML closes the tags that a page leaves open, so each tag nests in the one before.
const NESTED_PAGES = [
	{
		end: '<a href="/player/1/p"><div class="text-of">p</div></a>',
		name: 'maps, tables, rows and cells',
		parse: parseMatch,
		start: `${MATCH_HEADER}</div>`,
		tag: '<div class="vm-stats-game ovw-table ovw-row ovw-cell vlr-rounds-row-col">',
	},
	{
		name: 'the tags of the teams',
		parse: parseMatch,
		start: `${MATCH_HEADER}</div><div class="vm-stats-game"><div class="vlr-rounds">`,
		tag: '<div class="team">',
	},
	{
		name: 'the event of a match',
		parse: parseMatch,
		start: `${MATCH_HEADER}<a class="match-header-event">`,
		tag: '<div>',
	},
	{
		name: 'the notes of a match',
		parse: parseMatch,
		start: MATCH_HEADER,
		tag: '<div class="match-header-vs-note">',
	},
	{
		name: 'the score of a match',
		parse: parseMatch,
		start: `${MATCH_HEADER}<div class="sp-hide">`,
		tag: '<span>',
	},
	{
		name: 'the streams of a match',
		parse: parseMatch,
		start: `${MATCH_HEADER}</div><div class="sm-pane-streams">`,
		tag: '<div class="sm-btn">',
	},
	{
		name: 'a list of matches',
		parse: parseMatches,
		start: '',
		tag: '<a class="match-item" href="/1/a-vs-b"><div>',
	},
	{
		end: '<div class="event-item-title">A</div>',
		name: 'a list of events',
		parse: parseEvents,
		start: '<div class="events-container">',
		tag: '<a class="event-item" href="/event/1/a"><div>',
	},
	{
		name: 'the details of an event',
		parse: parseEvent,
		start: '<h1 class="event-header-main-title">A</h1><div class="event-header-main-meta">',
		tag: '<div>',
	},
	{
		name: 'the stages of an event',
		parse: parseEvent,
		start: '<h1 class="event-header-main-title">A</h1>',
		tag: '<a class="wf-subnav-item" href="/event/1/a"><div>',
	},
] as const satisfies Array<{
	end?: string;
	name: string;
	parse: (html: string, id: number) => object;
	start: string;
	tag: string;
}>;

/**
 * Counts how often a parser reads the children of an element. Each search and each read
 * of text does so for every element that it passes, so the count is the work of a parser
 * without the noise of a clock.
 */
function countReads(parse: () => object): number {
	let reads = 0;
	using _onend = vi
		.spyOn(DomHandler.prototype, 'onend')
		.mockImplementation(function countChildren(this: DomHandler) {
			for (const element of findAll(() => true, this.root.children)) {
				const { children } = element;
				Object.defineProperty(element, 'children', {
					get() {
						reads += 1;
						return children;
					},
				});
			}
		});
	parse();
	return reads;
}

describe('a page of nested elements', () => {
	it.for(NESTED_PAGES)(
		'takes work in proportion to its size for $name',
		({ parse, start, tag, ...page }, { expect }) => {
			const end = 'end' in page ? page.end : '';
			const reads = countReads(() => parse(`${start}${tag.repeat(30)}${end}`, 1));
			const readsOfDouble = countReads(() =>
				parse(`${start}${tag.repeat(60)}${end}`, 1),
			);

			expect(reads).toBeGreaterThan(30);
			expect(readsOfDouble).toBeLessThanOrEqual(reads * 2);
		},
	);

	it('lists the outer one of nested maps, not each of them', ({ expect }) => {
		const [{ end, start, tag }] = NESTED_PAGES;
		const match = parseMatch(`${start}${tag.repeat(6)}${end}`, 1).unwrap();

		expect(match.maps).toHaveLength(1);
		expect(match.maps[0]?.players).toMatchObject([
			{
				id: 1,
				name: 'p',
			},
		]);
	});
});
