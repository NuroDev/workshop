import { Result } from 'better-result';
import type { Document, Element } from 'domhandler';

import { BASE_URL } from '#/constants.ts';
import { MarkupError } from '#/errors.ts';
import {
	find,
	findAll,
	findInnermost,
	hasClass,
	parsePage,
	readId,
	readNumber,
	readText,
	readUrl,
} from '#/lib/dom.ts';
import { parseDuration, parseEasternTime } from '#/lib/time.ts';
import type {
	MapRound,
	MapScore,
	MapVeto,
	Match,
	MatchEvent,
	MatchMap,
	MatchStatus,
	MatchStream,
	MatchTeam,
	PlayerStats,
	TeamSide,
} from '#/types.ts';

const ROUND_METHODS: Readonly<Record<string, MapRound['method']>> = {
	boom: 'detonation',
	defuse: 'defuse',
	elim: 'elimination',
	time: 'time',
};

const STATUS_WORDS: ReadonlyArray<[words: RegExp, status: MatchStatus]> = [
	[/forfeit/iu, 'forfeited'],
	[/cancel/iu, 'cancelled'],
	[/final|complet/iu, 'completed'],
	[/live/iu, 'live'],
];

const TEAM_SIDES: ReadonlyArray<TeamSide> = ['team1', 'team2'];

/**
 * Parses the page of a match.
 *
 * @param html The HTML of the page
 * @param id The id of the match, which the page itself does not hold in one stable place
 * @returns The match, or a {@link MarkupError} when the page is not that of a match
 */
export function parseMatch(html: string, id: number): Result<Match, MarkupError> {
	const page = parsePage(html);

	const header = find(page, 'div.match-header');
	const team1 = find(header, 'a.match-header-link.mod-1');
	const team2 = find(header, 'a.match-header-link.mod-2');
	if (!header || !team1 || !team2) {
		return Result.err(
			new MarkupError({
				page: 'match',
				selector: header ? 'a.match-header-link' : 'div.match-header',
			}),
		);
	}

	const [score1, score2] = findAll(find(header, 'div.sp-hide'), 'span')
		.filter((span) => !hasClass(span, 'match-header-vs-score-colon'))
		.map(readNumber);
	const games = findAll(page, 'div.vm-stats-game').filter(
		(game) => game.attribs['data-game-id'] !== 'all',
	);
	const [tag1, tag2] = games
		.map((game) => findAll(find(game, 'div.vlr-rounds'), 'div.team').map(readText))
		.find((tags) => tags.some((tag) => tag !== null)) ?? [null, null];
	const notes = findAll(header, '.match-header-vs-note').map((note) => readText(note));
	const time = find(header, 'div.moment-tz-convert')?.attribs['data-utc-ts'];

	return Result.ok({
		bestOf: parseBestOf(notes),
		event: parseEventLink(find(header, 'a.match-header-event')),
		id,
		maps: games.map(parseMap),
		patch: parsePatch(header),
		scheduledAt: time === undefined ? null : parseEasternTime(time),
		status: parseStatus(header, notes),
		streams: parseStreams(page),
		team1: parseTeam(team1, {
			score: score1,
			tag: tag1,
		}),
		team2: parseTeam(team2, {
			score: score2,
			tag: tag2,
		}),
		url: `${BASE_URL}/${id}`,
		vetoes: parseVetoes(header),
	});
}

function parseTeam(
	link: Element,
	{ score = null, tag = null }: Partial<Pick<MatchTeam, 'score' | 'tag'>>,
): MatchTeam {
	return {
		id: readId(link),
		logo: readUrl(find(link, 'img'), 'src'),
		name: readText(find(link, 'div.wf-title-med')) ?? 'TBD',
		score,
		tag,
		url: readUrl(link, 'href'),
	};
}

function parseEventLink(link: Element | undefined): MatchEvent {
	const name = findInnermost(link, 'div').find(
		(div) => !hasClass(div, 'match-header-event-series'),
	);

	return {
		id: readId(link),
		logo: readUrl(find(link, 'img'), 'src'),
		name: readText(name),
		series: readText(find(link, 'div.match-header-event-series')),
	};
}

function parsePatch(header: Element): string | null {
	const text = readText(find(header, 'div.match-header-date')) ?? '';
	return /Patch (?<patch>[\d.]+)/u.exec(text)?.groups?.patch ?? null;
}

function parseBestOf(notes: Array<string | null>): number | null {
	const [bestOf] = notes.flatMap(
		(note) => /^bo(?<maps>\d+)$/iu.exec(note ?? '')?.groups?.maps ?? [],
	);
	return bestOf === undefined ? null : Number(bestOf);
}

function parseStatus(header: Element, notes: Array<string | null>): MatchStatus {
	const text = notes.join(' ');
	const [, status] = STATUS_WORDS.find(([words]) => words.test(text)) ?? [];
	if (status) return status;

	return find(header, 'span.match-header-vs-score-winner') ? 'completed' : 'upcoming';
}

function parseStreams(page: Document): Array<MatchStream> {
	return findAll(find(page, 'div.sm-pane-streams'), 'div.sm-btn').flatMap((button) => {
		const name = readText(find(button, 'span.sm-name'));
		const url = readUrl(find(button, 'a'), 'href');
		return name !== null && url !== null
			? [
					{
						name,
						url,
					},
				]
			: [];
	});
}

function parseVetoes(header: Element): Array<MapVeto> {
	const note = readText(find(header, 'div.match-header-note')) ?? '';

	return note.split(';').flatMap((step): Array<MapVeto> => {
		const remains = /^(?<map>.+) remains$/iu.exec(step.trim())?.groups;
		if (remains?.map !== undefined) {
			return [
				{
					action: 'remains',
					map: remains.map,
				},
			];
		}

		const choice = /^(?<team>.+?) (?<action>ban|pick) (?<map>.+)$/iu.exec(
			step.trim(),
		)?.groups;
		if (choice?.map === undefined || choice.team === undefined) return [];

		return [
			{
				action: choice.action?.toLowerCase() === 'ban' ? 'ban' : 'pick',
				map: choice.map,
				team: choice.team,
			},
		];
	});
}

function parseMap(game: Element, index: number): MatchMap {
	const header = find(game, 'div.vm-stats-game-header');
	const [team1, team2] = findAll(header, 'div.team');
	const name = readText(find(find(header, 'div.map'), 'span'))?.replace(/ PICK$/u, '');

	return {
		duration: parseDuration(readText(find(header, 'div.map-duration')) ?? ''),
		name: name === undefined || name === 'TBD' ? null : name,
		number: index + 1,
		players: findAll(game, 'div.ovw-table').flatMap(parsePlayers),
		rounds: findAll(game, 'div.vlr-rounds-row-col').flatMap(parseRound),
		team1Score: parseMapScore(team1),
		team2Score: parseMapScore(team2),
	};
}

function parseMapScore(team: Element | undefined): MapScore {
	const attack = readNumber(find(team, 'span.mod-t'));
	const defense = readNumber(find(team, 'span.mod-ct'));
	const total = readNumber(find(team, 'div.score'));

	return {
		attack,
		defense,
		overtime:
			attack === null || defense === null || total === null
				? null
				: total - attack - defense,
		total,
	};
}

function parseRound(column: Element): Array<MapRound> {
	const number = readNumber(find(column, 'div.rnd-num'));
	const squares = findAll(column, 'div.rnd-sq');
	const index = squares.findIndex((square) => hasClass(square, 'mod-win'));
	const square = squares[index];
	const winner = TEAM_SIDES[index];
	// The page has a column for each round that a map can have, played or not.
	if (number === null || !square || !winner) return [];

	const icon = find(square, 'img')?.attribs.src ?? '';
	const method = /\/round\/(?<method>\w+)\.webp/u.exec(icon)?.groups?.method ?? '';
	return [
		{
			method: ROUND_METHODS[method] ?? null,
			number,
			side: hasClass(square, 'mod-ct') ? 'defense' : 'attack',
			winner,
		},
	];
}

function parsePlayers(table: Element, index: number): Array<PlayerStats> {
	return findAll(table, 'div.ovw-row').flatMap((row) => {
		const link = find(row, 'a');
		const id = readId(link);
		const name = readText(find(link, 'div.text-of'));
		const team = TEAM_SIDES[index];
		const url = readUrl(link, 'href');
		if (id === null || name === null || team === undefined || url === null) return [];

		const stats = new Map(
			['div.ovw-cell', 'span.ovw-kda-stat']
				.flatMap((selector) => findAll(row, selector))
				.map((cell) => [
					cell.attribs['data-col'],
					readNumber(find(cell, 'span.mod-both')),
				]),
		);
		return [
			{
				acs: stats.get('acs') ?? null,
				adr: stats.get('adr') ?? null,
				agent: find(find(row, 'div.ovw-agents'), 'img')?.attribs.title ?? null,
				assists: stats.get('assists') ?? null,
				deaths: stats.get('deaths') ?? null,
				firstDeaths: stats.get('fd') ?? null,
				firstKills: stats.get('fb') ?? null,
				headshotPercent: stats.get('hsp') ?? null,
				id,
				kast: stats.get('kast') ?? null,
				kills: stats.get('kills') ?? null,
				name,
				team,
				url,
			},
		];
	});
}
