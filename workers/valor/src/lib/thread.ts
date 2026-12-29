import type { Match, MatchStatus } from '@nurodev/vlr-gg/parser';

const MAX_NAME_LENGTH = 100;

const TIER_TAG = 'VCT';

const REGION_TAGS: ReadonlyArray<{ name: string; pattern: RegExp }> = [
	{
		name: 'Americas',
		pattern: /\bamericas?\b/iu,
	},
	{
		name: 'China',
		pattern: /\bchina\b/iu,
	},
	{
		name: 'EMEA',
		pattern: /\bemea\b/iu,
	},
	{
		name: 'Pacific',
		pattern: /\bpacific\b/iu,
	},
];

const KIND_TAGS: ReadonlyArray<{
	isInternational: boolean;
	name: string;
	pattern: RegExp;
}> = [
	{
		isInternational: false,
		name: 'Kickoff',
		pattern: /\bkickoff\b/iu,
	},
	{
		isInternational: true,
		name: 'Masters',
		pattern: /\bmasters\b/iu,
	},
	{
		isInternational: true,
		name: 'Champions',
		pattern: /\bchampions\b/iu,
	},
	{
		isInternational: false,
		name: 'Stage',
		pattern: /\bstage\b/iu,
	},
];

const STATUS_TAGS: Readonly<Record<MatchStatus, string | null>> = {
	cancelled: null,
	completed: 'Completed',
	forfeited: 'Forfeited',
	live: 'Live',
	upcoming: 'Live',
};

/**
 * Names the thread of a match after its teams, event and stage.
 */
export function buildThreadName({ event, team1, team2 }: Match): string {
	const name = [`${team1.name} vs ${team2.name}`, event.name, event.series]
		.filter((part) => part !== null)
		.join(' | ');

	return name.length > MAX_NAME_LENGTH
		? `${name.slice(0, MAX_NAME_LENGTH - 1)}…`
		: name;
}

/**
 * Lists the names of the tags for the thread of a match.
 */
export function listThreadTags(match: Match, status: MatchStatus | null): Array<string> {
	const event = match.event.name ?? '';
	const kind = KIND_TAGS.find(({ pattern }) => pattern.test(event));
	const region =
		REGION_TAGS.find(({ pattern }) => pattern.test(event))?.name ??
		(kind?.isInternational ? 'International' : undefined);

	return [region, kind?.name, TIER_TAG, status && STATUS_TAGS[status]].filter(
		(tag) => typeof tag === 'string',
	);
}
