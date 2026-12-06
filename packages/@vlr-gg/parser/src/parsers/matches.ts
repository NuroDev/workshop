import { Result } from 'better-result';
import type { AnyNode } from 'domhandler';

import type { ParsedMatchesItem } from '#/types/matches.ts';
import {
	extractIdFromUrl,
	extractSlugFromUrl,
	getAttribute,
	getText,
	hasClass,
	parseHtml,
	querySelector,
	querySelectorAll,
} from '#/utils/dom.ts';
import { normalizeText, normalizeUrl, parseMatchStatus } from '#/utils/shared.ts';

function getWinningTeam(
	team1El: AnyNode | undefined,
	team2El: AnyNode | undefined,
): 'team1' | 'team2' | null {
	if (hasClass(team1El, 'mod-winner')) return 'team1';
	if (hasClass(team2El, 'mod-winner')) return 'team2';
	return null;
}

/**
 * Parses the VLR.gg `/matches` or `/matches/results` page HTML
 * into an array of match list items.
 *
 * Extracts match ID, slug, status, team names, and scores
 * from each `a.match-item` element.
 *
 * @param html - The raw HTML string of the matches page.
 *
 * @returns A {@link Result} containing the parsed match items, or an error.
 */
export function parseMatches(html: string): Result<Array<ParsedMatchesItem>, Error> {
	try {
		const doc = parseHtml(html);
		const matchElements = querySelectorAll(doc, 'a.match-item');
		const items = new Array<ParsedMatchesItem>();

		for (const el of matchElements) {
			const href = getAttribute(el, 'href') ?? '';
			const id = extractIdFromUrl(href);
			if (!id) continue;

			const slug = extractSlugFromUrl(href);

			// Status
			const statusEl = querySelector(el, 'div.ml-status');
			const statusText = getText(statusEl);
			const parsedStatus = parseMatchStatus(statusText);

			// Teams
			const [team1El, team2El] = querySelectorAll(el, 'div.match-item-vs-team');

			// Winner marker (`mod-winner` on the team block, completed rows only)
			const winningTeam = getWinningTeam(team1El, team2El);

			// A marked winner means the row is decided even when the status
			// text is missing or unrecognized.
			const status =
				parsedStatus === 'upcoming' && winningTeam !== null
					? 'completed'
					: parsedStatus;

			const team1Name = team1El
				? normalizeText(getText(querySelector(team1El, 'div.text-of')))
				: null;
			const team2Name = team2El
				? normalizeText(getText(querySelector(team2El, 'div.text-of')))
				: null;

			// Scores
			const score1El = team1El
				? querySelector(team1El, 'div.match-item-vs-team-score')
				: null;
			const score2El = team2El
				? querySelector(team2El, 'div.match-item-vs-team-score')
				: null;
			const scoreTeam1 = score1El
				? Number.parseInt(getText(score1El).trim(), 10)
				: null;
			const scoreTeam2 = score2El
				? Number.parseInt(getText(score2El).trim(), 10)
				: null;

			// Event (name and series). The event name is a trailing text node
			// of `.match-item-event`, alongside an inner `.match-item-event-series`
			// element holding the series label.
			const eventEl = querySelector(el, 'div.match-item-event');
			const eventSeriesEl = eventEl
				? querySelector(eventEl, 'div.match-item-event-series')
				: null;
			const eventSeriesText = eventSeriesEl
				? normalizeText(getText(eventSeriesEl))
				: '';
			const eventSeries = eventSeriesText.length > 0 ? eventSeriesText : null;
			const eventFullText = eventEl ? normalizeText(getText(eventEl)) : '';
			let eventName: string | null = null;
			if (eventSeries && eventFullText.startsWith(eventSeries)) {
				const remainder = eventFullText.slice(eventSeries.length).trim();
				eventName = remainder.length > 0 ? remainder : null;
			} else if (eventFullText.length > 0) {
				eventName = eventFullText;
			}

			items.push({
				eventName,
				eventSeries,
				id,
				slug,
				status,
				team1: {
					name: team1Name ?? null,
					score: (Number.isNaN(scoreTeam1) ? null : scoreTeam1) ?? null,
				},
				team2: {
					name: team2Name ?? null,
					score: (Number.isNaN(scoreTeam2) ? null : scoreTeam2) ?? null,
				},
				url: normalizeUrl(href) ?? href,
				winningTeam,
			});
		}

		return Result.ok(items);
	} catch (error) {
		return Result.err(
			error instanceof Error ? error : new Error('Failed to parse match list'),
		);
	}
}
