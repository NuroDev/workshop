import { Result } from 'better-result';

import {
	extractIdFromUrl,
	extractSlugFromUrl,
	getAttribute,
	getText,
	parseHtml,
	querySelector,
	querySelectorAll,
} from '~/dom';
import { normalizeText, parseMatchStatus } from '~/parsers/shared';
import type { ParsedMatchListItem } from '~/types';

/**
 * Parses the VLR.gg `/matches` or `/matches/results` page HTML
 * into an array of match list items.
 *
 * Extracts match ID, slug, status, ETA, scheduled time, team names,
 * scores, event name, and event logo from each `a.match-item` element.
 *
 * @param html - The raw HTML string of the matches page.
 *
 * @returns A {@link Result} containing the parsed match items, or an error.
 */
export function parseMatchList(html: string): Result<Array<ParsedMatchListItem>, Error> {
	try {
		const doc = parseHtml(html);
		const matchElements = querySelectorAll(doc, 'a.match-item');
		const items = new Array<ParsedMatchListItem>();

		for (const el of matchElements) {
			const href = getAttribute(el, 'href') ?? '';
			const id = extractIdFromUrl(href);
			if (!id) continue;

			const slug = extractSlugFromUrl(href);

			// Status
			const statusEl = querySelector(el, 'div.ml-status');
			const statusText = getText(statusEl);
			const status = parseMatchStatus(statusText);

			// ETA
			const etaEl = querySelector(el, 'div.ml-eta');
			const eta = getText(etaEl) || undefined;

			// Time
			const timeEl = querySelector(el, 'div.match-item-time');
			const scheduledAt = normalizeText(getText(timeEl)) || undefined;

			// Teams
			const teamEls = querySelectorAll(el, 'div.match-item-vs-team');
			const team1El = teamEls[0];
			const team2El = teamEls[1];

			const team1Name = team1El
				? normalizeText(getText(querySelector(team1El, 'div.text-of')))
				: undefined;
			const team2Name = team2El
				? normalizeText(getText(querySelector(team2El, 'div.text-of')))
				: undefined;

			// Scores
			const score1El = team1El
				? querySelector(team1El, 'div.match-item-vs-team-score')
				: null;
			const score2El = team2El
				? querySelector(team2El, 'div.match-item-vs-team-score')
				: null;
			const scoreTeam1 = score1El
				? Number.parseInt(getText(score1El).trim(), 10)
				: undefined;
			const scoreTeam2 = score2El
				? Number.parseInt(getText(score2El).trim(), 10)
				: undefined;

			// Event
			const eventEl = querySelector(el, 'div.match-item-event');
			const eventName = eventEl ? normalizeText(getText(eventEl)) : undefined;

			// Event logo
			const iconEl = querySelector(el, 'div.match-item-icon');
			const iconImg = iconEl ? querySelector(iconEl, 'img') : null;
			const eventLogo = iconImg ? getAttribute(iconImg, 'src') : undefined;

			items.push({
				eta,
				eventLogo,
				eventName,
				id,
				scheduledAt,
				scoreTeam1: Number.isNaN(scoreTeam1) ? undefined : scoreTeam1,
				scoreTeam2: Number.isNaN(scoreTeam2) ? undefined : scoreTeam2,
				slug,
				status,
				team1Name,
				team2Name,
				url: href,
			});
		}

		return Result.ok(items);
	} catch (error) {
		return Result.err(
			error instanceof Error ? error : new Error('Failed to parse match list'),
		);
	}
}
