export interface SelectorExpectation {
	/** Child selectors that must exist within at least one matched element. */
	children?: Array<string>;
	/** Minimum number of elements that must match (default: 1). */
	minCount?: number;
	selector: string;
}

export interface PageManifest {
	name: string;
	selectors: Array<SelectorExpectation>;
	snapshotFile: string;
	urlPath: string;
}

/**
 * Selectors used by `parseMatch` in `src/parsers/match.ts`.
 */
const MATCH_DETAIL_SELECTORS = [
	{
		selector: 'div.match-header',
	},
	{
		children: ['div'],
		selector: 'a.match-header-event',
	},
	{
		selector: 'a.match-header-link.mod-1',
	},
	{
		selector: 'a.match-header-link.mod-2',
	},
	{
		selector: 'div.moment-tz-convert',
	},
	{
		selector: 'div.match-header-vs-score',
	},
	{
		children: ['span'],
		selector: 'div.sp-hide',
	},
	{
		children: ['div.vm-stats-game-header'],
		minCount: 1,
		selector: 'div.vm-stats-game',
	},
	{
		children: ['div.map', 'div.team'],
		minCount: 1,
		selector: 'div.vm-stats-game-header',
	},
	{
		children: ['div.ovw-row'],
		minCount: 2,
		selector: 'div.ovw-table',
	},
	{
		minCount: 10,
		selector: 'div.ovw-cell.mod-player',
	},
	{
		children: ['span.mod-both'],
		minCount: 10,
		selector: 'div.ovw-cell[data-col]',
	},
	{
		children: ['span.mod-both'],
		minCount: 10,
		selector: 'span.ovw-kda-stat[data-col]',
	},
	{
		children: ['img'],
		minCount: 10,
		selector: 'div.ovw-agents',
	},
	{
		selector: 'div.match-header-note',
	},
	{
		children: ['div.vlr-rounds-row-col'],
		minCount: 1,
		selector: 'div.vlr-rounds',
	},
	{
		children: ['div.rnd-num', 'div.rnd-sq'],
		minCount: 10,
		selector: 'div.vlr-rounds-row-col',
	},
	{
		children: ['img'],
		minCount: 10,
		selector: 'div.rnd-sq.mod-win',
	},
	{
		minCount: 10,
		selector: 'div.ovw-player-tag',
	},
] satisfies Array<SelectorExpectation>;

/**
 * Selectors used by `parseMatchList` in `src/parsers/matches/index.ts`.
 */
const MATCH_RESULTS_SELECTORS = [
	{
		children: ['div.ml-status', 'div.match-item-vs-team', 'div.match-item-event'],
		minCount: 5,
		selector: 'a.match-item',
	},
	{
		children: ['div.text-of'],
		minCount: 10,
		selector: 'div.match-item-vs-team',
	},
	{
		minCount: 10,
		selector: 'div.match-item-vs-team-score',
	},
	{
		minCount: 5,
		selector: 'div.match-item-vs-team.mod-winner',
	},
] satisfies Array<SelectorExpectation>;

/**
 * Selectors used by `parseEvents` in `src/parsers/events.ts`.
 */
const EVENT_LIST_SELECTORS = [
	{
		children: [
			'div.event-item-inner',
			'div.event-item-title',
			'div.event-item-thumb',
		],
		minCount: 5,
		selector: 'a.event-item',
	},
	{
		minCount: 5,
		selector: 'span.event-item-desc-item-status',
	},
	{
		minCount: 5,
		selector: 'div.event-item-desc-item.mod-prize',
	},
	{
		minCount: 5,
		selector: 'div.event-item-desc-item.mod-dates',
	},
] satisfies Array<SelectorExpectation>;

/**
 * Selectors used by `parseEvent` in `src/parsers/event.ts`.
 */
const EVENT_DETAIL_SELECTORS = [
	{
		selector: 'div.event-header',
	},
	{
		children: ['img'],
		selector: 'div.event-header-thumb',
	},
	{
		selector: 'h1.event-header-main-title',
	},
	{
		children: ['a'],
		selector: 'div.event-header-main-bc',
	},
	{
		children: ['div.label', 'div.value'],
		minCount: 1,
		selector: 'div.event-header-main-meta',
	},
	{
		children: ['div.wf-subnav-item-title'],
		minCount: 1,
		selector: 'a.wf-subnav-item',
	},
] satisfies Array<SelectorExpectation>;

export const PAGE_MANIFESTS = [
	{
		name: 'Event detail',
		selectors: EVENT_DETAIL_SELECTORS,
		snapshotFile: 'event-detail-2787.html',
		urlPath: '/event/2787/challengers-2026-brazil-gamers-club-stage-1',
	},
	{
		name: 'Event list',
		selectors: EVENT_LIST_SELECTORS,
		snapshotFile: 'event-list.html',
		urlPath: '/events',
	},
	{
		name: 'Match detail',
		selectors: MATCH_DETAIL_SELECTORS,
		snapshotFile: 'match-detail-608883.html',
		urlPath:
			'/608883/mibr-academy-vs-2game-esports-challengers-2026-brazil-gamers-club-stage-1-w3',
	},
	{
		name: 'Match results',
		selectors: MATCH_RESULTS_SELECTORS,
		snapshotFile: 'match-results.html',
		urlPath: '/matches/results',
	},
] satisfies Array<PageManifest>;
