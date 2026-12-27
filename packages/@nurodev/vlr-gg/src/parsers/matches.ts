import { Result } from 'better-result';
import type { Element } from 'domhandler';

import { MarkupError } from '#/errors.ts';
import {
	find,
	findAll,
	hasClass,
	parsePage,
	readId,
	readNumber,
	readText,
	readUrl,
} from '#/lib/dom.ts';
import type { MatchListItem, MatchListTeam, TeamSide } from '#/types.ts';

const MATCH_SELECTOR = 'a.match-item';

/**
 * Parses a list of matches, `/matches` or `/matches/results`.
 *
 * @param html The HTML of the page
 * @returns The matches, or a {@link MarkupError} when the page lists none, as a page past
 *   the last one does
 */
export function parseMatches(html: string): Result<Array<MatchListItem>, MarkupError> {
	const matches = findAll(parsePage(html), MATCH_SELECTOR).flatMap(parseItem);

	return matches.length > 0
		? Result.ok(matches)
		: Result.err(
				new MarkupError({
					page: 'matches',
					selector: MATCH_SELECTOR,
				}),
			);
}

function parseItem(item: Element): Array<MatchListItem> {
	const id = readId(item);
	const url = readUrl(item, 'href');
	if (id === null || url === null) return [];

	const [team1, team2] = findAll(item, 'div.match-item-vs-team');
	const event = find(item, 'div.match-item-event');
	const series = readText(find(event, 'div.match-item-event-series'));
	const winner = parseWinner(team1, team2);

	return [
		{
			event: {
				// The name is loose text after the element of the series.
				name:
					readText(event)
						?.slice(series?.length ?? 0)
						.trim() ?? null,
				series,
			},
			id,
			status: parseStatus(readText(find(item, 'div.ml-status')), winner),
			team1: parseTeam(team1),
			team2: parseTeam(team2),
			url,
			winner,
		},
	];
}

function parseTeam(team: Element | undefined): MatchListTeam {
	return {
		name: readText(find(team, 'div.text-of')) ?? 'TBD',
		score: readNumber(find(team, 'div.match-item-vs-team-score')),
	};
}

function parseWinner(
	team1: Element | undefined,
	team2: Element | undefined,
): TeamSide | null {
	if (team1 && hasClass(team1, 'mod-winner')) return 'team1';
	if (team2 && hasClass(team2, 'mod-winner')) return 'team2';
	return null;
}

function parseStatus(
	text: string | null,
	winner: TeamSide | null,
): MatchListItem['status'] {
	if (winner !== null || /^(?:completed|final)$/iu.test(text ?? '')) return 'completed';
	return /^live$/iu.test(text ?? '') ? 'live' : 'upcoming';
}
