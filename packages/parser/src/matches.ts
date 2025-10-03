import type { MatchSchema, MatchTeamSchema } from '@valor/schema';
import type { z } from 'zod';

import { BASE_VLR_URL } from './constants';
import {
	eq,
	filter,
	getAttribute,
	getText,
	parseHtml,
	querySelector,
	querySelectorAll,
	removeChildren,
} from './utils/dom';

/**
 * Parses live match scores from VLR.gg HTML content.
 *
 * @param html - The HTML string containing the matches page content
 * @returns An array of validated match objects matching the MatchSchema
 *
 * @example
 * ```ts
 * const response = await fetch('https://www.vlr.gg/matches');
 * const html = await response.text();
 * const matches = parseLiveMatches(html);
 * ```
 */
export function parseLiveMatches(html: string): Array<z.infer<typeof MatchSchema>> {
	const doc = parseHtml(html);

	const matches: Array<z.infer<typeof MatchSchema>> = [];
	const allElements = querySelectorAll(doc, 'a.wf-module-item.match-item');
	const elements = filter(allElements, (el) => {
		const statusEl = querySelector(el, '.ml-status');
		return statusEl ? getText(statusEl) === 'Live' : false;
	});

	for (const element of elements) {
		const etaEl = querySelector(element, '.ml-eta');
		const eta = etaEl ? getText(etaEl) : '';

		const eventEl = querySelector(element, '.match-item-event');
		const event = eventEl ? getText(removeChildren(eventEl)) : '';

		const seriesEl = querySelector(element, '.match-item-event-series');
		const series = seriesEl ? getText(seriesEl) : '';

		const statusEl = querySelector(element, '.ml-status');
		const status = statusEl ? getText(statusEl) : '';

		const teamEls = querySelectorAll(element, '.match-item-vs-team');
		const team1El = eq(teamEls, 0);
		const team1FlagEl = team1El ? querySelector(team1El, '.flag') : null;
		const team1NameEl = team1El
			? querySelector(team1El, '.match-item-vs-team-name .text-of')
			: null;
		const team1ScoreEl = team1El
			? querySelector(team1El, '.match-item-vs-team-score')
			: null;

		const team1 = {
			flag: team1FlagEl
				? getAttribute(team1FlagEl, 'class')
						?.split(' ')[1]
						?.replace('mod-', '') || ''
				: '',
			name: team1NameEl ? getText(removeChildren(team1NameEl)) : '',
			score: team1ScoreEl ? getText(team1ScoreEl) : '',
		} satisfies z.infer<typeof MatchTeamSchema>;

		const team2El = eq(teamEls, 1);
		const team2FlagEl = team2El ? querySelector(team2El, '.flag') : null;
		const team2NameEl = team2El
			? querySelector(team2El, '.match-item-vs-team-name .text-of')
			: null;
		const team2ScoreEl = team2El
			? querySelector(team2El, '.match-item-vs-team-score')
			: null;

		const team2 = {
			flag: team2FlagEl
				? getAttribute(team2FlagEl, 'class')
						?.split(' ')[1]
						?.replace('mod-', '') || ''
				: '',
			name: team2NameEl ? getText(removeChildren(team2NameEl)) : '',
			score: team2ScoreEl ? getText(team2ScoreEl) : '',
		} satisfies z.infer<typeof MatchTeamSchema>;

		const imgEl = querySelector(element, '.match-item-icon img');
		const thumbnailSrc = imgEl ? getAttribute(imgEl, 'src') || '' : '';
		const thumbnailUrl = thumbnailSrc.startsWith('//')
			? `https:${thumbnailSrc}`
			: thumbnailSrc;

		const timeEl = querySelector(element, '.match-item-time');
		const time = timeEl ? getText(timeEl) : '';

		const href = getAttribute(element, 'href') || '';
		const url = new URL(href, BASE_VLR_URL).href;

		matches.push({
			eta,
			event,
			series,
			status,
			teams: [team1, team2],
			thumbnailUrl,
			time,
			url,
		});
	}

	return matches;
}

/**
 * Parses match results from VLR.gg HTML content.
 *
 * @param html - The HTML string containing the match results page content
 * @returns An array of validated match objects matching the MatchSchema
 *
 * @example
 * ```ts
 * const response = await fetch('https://www.vlr.gg/matches/results');
 * const html = await response.text();
 * const matches = parseMatchResults(html);
 * ```
 */
export function parseMatchResults(html: string): Array<z.infer<typeof MatchSchema>> {
	const doc = parseHtml(html);

	const matches: Array<z.infer<typeof MatchSchema>> = [];
	const elements = querySelectorAll(doc, 'a.wf-module-item.match-item');

	for (const element of elements) {
		const etaEl = querySelector(element, '.ml-eta');
		const eta = etaEl ? getText(etaEl) : '';

		const eventEl = querySelector(element, '.match-item-event');
		const event = eventEl ? getText(removeChildren(eventEl)) : '';

		const seriesEl = querySelector(element, '.match-item-event-series');
		const series = seriesEl ? getText(seriesEl) : '';

		const statusEl = querySelector(element, '.ml-status');
		const status = statusEl ? getText(statusEl) : '';

		const teamEls = querySelectorAll(element, '.match-item-vs-team');
		const team1El = eq(teamEls, 0);
		const team1FlagEl = team1El ? querySelector(team1El, '.flag') : null;
		const team1NameEl = team1El
			? querySelector(team1El, '.match-item-vs-team-name .text-of')
			: null;
		const team1ScoreEl = team1El
			? querySelector(team1El, '.match-item-vs-team-score')
			: null;

		const team1 = {
			flag: team1FlagEl
				? getAttribute(team1FlagEl, 'class')
						?.split(' ')[1]
						?.replace('mod-', '') || ''
				: '',
			name: team1NameEl ? getText(removeChildren(team1NameEl)) : '',
			score: team1ScoreEl ? getText(team1ScoreEl) : '',
		} satisfies z.infer<typeof MatchTeamSchema>;

		const team2El = eq(teamEls, 1);
		const team2FlagEl = team2El ? querySelector(team2El, '.flag') : null;
		const team2NameEl = team2El
			? querySelector(team2El, '.match-item-vs-team-name .text-of')
			: null;
		const team2ScoreEl = team2El
			? querySelector(team2El, '.match-item-vs-team-score')
			: null;

		const team2 = {
			flag: team2FlagEl
				? getAttribute(team2FlagEl, 'class')
						?.split(' ')[1]
						?.replace('mod-', '') || ''
				: '',
			name: team2NameEl ? getText(removeChildren(team2NameEl)) : '',
			score: team2ScoreEl ? getText(team2ScoreEl) : '',
		} satisfies z.infer<typeof MatchTeamSchema>;

		const imgEl = querySelector(element, '.match-item-icon img');
		const thumbnailSrc = imgEl ? getAttribute(imgEl, 'src') || '' : '';
		const thumbnailUrl = thumbnailSrc.startsWith('//')
			? `https:${thumbnailSrc}`
			: thumbnailSrc;

		const timeEl = querySelector(element, '.match-item-time');
		const time = timeEl ? getText(timeEl) : '';

		const href = getAttribute(element, 'href') || '';
		const url = new URL(href, BASE_VLR_URL).href;

		matches.push({
			eta,
			event,
			series,
			status,
			teams: [team1, team2],
			thumbnailUrl,
			time,
			url,
		});
	}

	return matches;
}

/**
 * Parses upcoming matches from VLR.gg HTML content.
 *
 * @param html - The HTML string containing the matches page content
 * @returns An array of validated match objects matching the MatchSchema
 *
 * @example
 * ```ts
 * const response = await fetch('https://www.vlr.gg/matches');
 * const html = await response.text();
 * const matches = parseUpcomingMatches(html);
 * ```
 */
export function parseUpcomingMatches(html: string): Array<z.infer<typeof MatchSchema>> {
	const doc = parseHtml(html);

	const matches: Array<z.infer<typeof MatchSchema>> = [];
	const allElements = querySelectorAll(doc, 'a.wf-module-item.match-item');
	const elements = filter(allElements, (el) => {
		const statusEl = querySelector(el, '.ml-status');
		return statusEl ? getText(statusEl) === 'Upcoming' : false;
	});

	for (const element of elements) {
		const etaEl = querySelector(element, '.ml-eta');
		const eta = etaEl ? getText(etaEl) : '';

		const eventEl = querySelector(element, '.match-item-event');
		const event = eventEl ? getText(removeChildren(eventEl)) : '';

		const seriesEl = querySelector(element, '.match-item-event-series');
		const series = seriesEl ? getText(seriesEl) : '';

		const statusEl = querySelector(element, '.ml-status');
		const status = statusEl ? getText(statusEl) : '';

		const teamEls = querySelectorAll(element, '.match-item-vs-team');
		const team1El = eq(teamEls, 0);
		const team1FlagEl = team1El ? querySelector(team1El, '.flag') : null;
		const team1NameEl = team1El
			? querySelector(team1El, '.match-item-vs-team-name .text-of')
			: null;
		const team1ScoreEl = team1El
			? querySelector(team1El, '.match-item-vs-team-score')
			: null;

		const team1 = {
			flag: team1FlagEl
				? getAttribute(team1FlagEl, 'class')
						?.split(' ')[1]
						?.replace('mod-', '') || ''
				: '',
			name: team1NameEl ? getText(removeChildren(team1NameEl)) : '',
			score: team1ScoreEl ? getText(team1ScoreEl) : '',
		} satisfies z.infer<typeof MatchTeamSchema>;

		const team2El = eq(teamEls, 1);
		const team2FlagEl = team2El ? querySelector(team2El, '.flag') : null;
		const team2NameEl = team2El
			? querySelector(team2El, '.match-item-vs-team-name .text-of')
			: null;
		const team2ScoreEl = team2El
			? querySelector(team2El, '.match-item-vs-team-score')
			: null;

		const team2 = {
			flag: team2FlagEl
				? getAttribute(team2FlagEl, 'class')
						?.split(' ')[1]
						?.replace('mod-', '') || ''
				: '',
			name: team2NameEl ? getText(removeChildren(team2NameEl)) : '',
			score: team2ScoreEl ? getText(team2ScoreEl) : '',
		} satisfies z.infer<typeof MatchTeamSchema>;

		const imgEl = querySelector(element, '.match-item-icon img');
		const thumbnailSrc = imgEl ? getAttribute(imgEl, 'src') || '' : '';
		const thumbnailUrl = thumbnailSrc.startsWith('//')
			? `https:${thumbnailSrc}`
			: thumbnailSrc;

		const timeEl = querySelector(element, '.match-item-time');
		const time = timeEl ? getText(timeEl) : '';

		const href = getAttribute(element, 'href') || '';
		const url = new URL(href, BASE_VLR_URL).href;

		matches.push({
			eta,
			event,
			series,
			status,
			teams: [team1, team2],
			thumbnailUrl,
			time,
			url,
		});
	}

	return matches;
}
