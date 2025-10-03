import type { MatchSchema, MatchTeamSchema } from '@valor/schema';
import { load as parseHtml } from 'cheerio';
import type { z } from 'zod';

import { BASE_VLR_URL } from './constants';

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
	const $ = parseHtml(html);

	const matches: Array<z.infer<typeof MatchSchema>> = [];
	const elements = $('a.wf-module-item.match-item')
		.filter((_, el) => {
			const status = $(el).find('.ml-status').text().trim();
			return status === 'Live';
		})
		.toArray();

	for (const element of elements) {
		const $el = $(element);

		const eta = $el.find('.ml-eta').text().trim();

		const event = $el
			.find('.match-item-event')
			.clone()
			.children()
			.remove()
			.end()
			.text()
			.trim();

		const series = $el.find('.match-item-event-series').text().trim();

		const status = $el.find('.ml-status').text().trim();

		const team1 = {
			flag:
				$el
					.find('.match-item-vs-team')
					.eq(0)
					.find('.flag')
					.attr('class')
					?.split(' ')[1]
					?.replace('mod-', '') || '',
			name: $el
				.find('.match-item-vs-team')
				.eq(0)
				.find('.match-item-vs-team-name .text-of')
				.clone()
				.children()
				.remove()
				.end()
				.text()
				.trim(),
			score: $el
				.find('.match-item-vs-team')
				.eq(0)
				.find('.match-item-vs-team-score')
				.text()
				.trim(),
		} satisfies z.infer<typeof MatchTeamSchema>;

		const team2 = {
			flag:
				$el
					.find('.match-item-vs-team')
					.eq(1)
					.find('.flag')
					.attr('class')
					?.split(' ')[1]
					?.replace('mod-', '') || '',
			name: $el
				.find('.match-item-vs-team')
				.eq(1)
				.find('.match-item-vs-team-name .text-of')
				.clone()
				.children()
				.remove()
				.end()
				.text()
				.trim(),
			score: $el
				.find('.match-item-vs-team')
				.eq(1)
				.find('.match-item-vs-team-score')
				.text()
				.trim(),
		} satisfies z.infer<typeof MatchTeamSchema>;

		const thumbnailSrc = $el.find('.match-item-icon img').attr('src') || '';
		const thumbnailUrl = thumbnailSrc.startsWith('//')
			? `https:${thumbnailSrc}`
			: thumbnailSrc;

		const time = $el.find('.match-item-time').text().trim();

		const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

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
	const $ = parseHtml(html);

	const matches: Array<z.infer<typeof MatchSchema>> = [];
	const elements = $('a.wf-module-item.match-item').toArray();

	for (const element of elements) {
		const $el = $(element);

		const eta = $el.find('.ml-eta').text().trim();

		const event = $el
			.find('.match-item-event')
			.clone()
			.children()
			.remove()
			.end()
			.text()
			.trim();

		const series = $el.find('.match-item-event-series').text().trim();

		const status = $el.find('.ml-status').text().trim();

		const team1 = {
			flag:
				$el
					.find('.match-item-vs-team')
					.eq(0)
					.find('.flag')
					.attr('class')
					?.split(' ')[1]
					?.replace('mod-', '') || '',
			name: $el
				.find('.match-item-vs-team')
				.eq(0)
				.find('.match-item-vs-team-name .text-of')
				.clone()
				.children()
				.remove()
				.end()
				.text()
				.trim(),
			score: $el
				.find('.match-item-vs-team')
				.eq(0)
				.find('.match-item-vs-team-score')
				.text()
				.trim(),
		} satisfies z.infer<typeof MatchTeamSchema>;

		const team2 = {
			flag:
				$el
					.find('.match-item-vs-team')
					.eq(1)
					.find('.flag')
					.attr('class')
					?.split(' ')[1]
					?.replace('mod-', '') || '',
			name: $el
				.find('.match-item-vs-team')
				.eq(1)
				.find('.match-item-vs-team-name .text-of')
				.clone()
				.children()
				.remove()
				.end()
				.text()
				.trim(),
			score: $el
				.find('.match-item-vs-team')
				.eq(1)
				.find('.match-item-vs-team-score')
				.text()
				.trim(),
		} satisfies z.infer<typeof MatchTeamSchema>;

		const thumbnailSrc = $el.find('.match-item-icon img').attr('src') || '';
		const thumbnailUrl = thumbnailSrc.startsWith('//')
			? `https:${thumbnailSrc}`
			: thumbnailSrc;

		const time = $el.find('.match-item-time').text().trim();

		const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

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
	const $ = parseHtml(html);

	const matches: Array<z.infer<typeof MatchSchema>> = [];
	const elements = $('a.wf-module-item.match-item')
		.filter((_, el) => {
			const status = $(el).find('.ml-status').text().trim();
			return status === 'Upcoming';
		})
		.toArray();

	for (const element of elements) {
		const $el = $(element);

		const eta = $el.find('.ml-eta').text().trim();

		const event = $el
			.find('.match-item-event')
			.clone()
			.children()
			.remove()
			.end()
			.text()
			.trim();

		const series = $el.find('.match-item-event-series').text().trim();

		const status = $el.find('.ml-status').text().trim();

		const team1 = {
			flag:
				$el
					.find('.match-item-vs-team')
					.eq(0)
					.find('.flag')
					.attr('class')
					?.split(' ')[1]
					?.replace('mod-', '') || '',
			name: $el
				.find('.match-item-vs-team')
				.eq(0)
				.find('.match-item-vs-team-name .text-of')
				.clone()
				.children()
				.remove()
				.end()
				.text()
				.trim(),
			score: $el
				.find('.match-item-vs-team')
				.eq(0)
				.find('.match-item-vs-team-score')
				.text()
				.trim(),
		} satisfies z.infer<typeof MatchTeamSchema>;

		const team2 = {
			flag:
				$el
					.find('.match-item-vs-team')
					.eq(1)
					.find('.flag')
					.attr('class')
					?.split(' ')[1]
					?.replace('mod-', '') || '',
			name: $el
				.find('.match-item-vs-team')
				.eq(1)
				.find('.match-item-vs-team-name .text-of')
				.clone()
				.children()
				.remove()
				.end()
				.text()
				.trim(),
			score: $el
				.find('.match-item-vs-team')
				.eq(1)
				.find('.match-item-vs-team-score')
				.text()
				.trim(),
		} satisfies z.infer<typeof MatchTeamSchema>;

		const thumbnailSrc = $el.find('.match-item-icon img').attr('src') || '';
		const thumbnailUrl = thumbnailSrc.startsWith('//')
			? `https:${thumbnailSrc}`
			: thumbnailSrc;

		const time = $el.find('.match-item-time').text().trim();

		const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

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
