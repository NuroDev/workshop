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
 * Selectors used by `parseMatchDetail` in `src/parsers/matches/detail.ts`.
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
		children: ['tr'],
		minCount: 2,
		selector: 'table.mod-overview',
	},
	{
		minCount: 10,
		selector: 'td.mod-player',
	},
	{
		children: ['span.mod-both'],
		minCount: 10,
		selector: 'td.mod-stat',
	},
	{
		children: ['img'],
		minCount: 10,
		selector: 'td.mod-agents',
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
] satisfies Array<SelectorExpectation>;

export const PAGE_MANIFESTS = [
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
