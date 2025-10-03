import type { StatSchema } from '@valor/schema';
import { load as parseHtml } from 'cheerio';
import type { z } from 'zod';

import { BASE_VLR_URL } from './constants';

/**
 * Parses player statistics from VLR.gg HTML content.
 *
 * @param html - The HTML string containing the stats page content
 * @returns An array of validated stat objects matching the StatSchema
 *
 * @example
 * ```ts
 * const response = await fetch('https://www.vlr.gg/stats?region=na&timespan=30');
 * const html = await response.text();
 * const stats = parseStats(html);
 * ```
 */
export function parseStats(html: string): Array<z.infer<typeof StatSchema>> {
	const $ = parseHtml(html);

	const stats: Array<z.infer<typeof StatSchema>> = [];
	const elements = $('table.wf-table tbody tr').toArray();

	for (const element of elements) {
		const $el = $(element);

		const agents = $el
			.find('.mod-agents img')
			.map((_, img) => {
				const src = $(img).attr('src') || '';
				return src.split('/').pop()?.replace('.png', '') || '';
			})
			.get();

		const assists = Number.parseInt($el.find('td').eq(18).text().trim(), 10);

		const assistsPerRound = Number.parseFloat($el.find('td').eq(9).text().trim());

		const averageCombatScore = Number.parseFloat($el.find('td').eq(4).text().trim());

		const averageDamagePerRound = Number.parseFloat(
			$el.find('td').eq(7).text().trim(),
		);

		const clutchSuccessPercentage = Number.parseFloat(
			$el.find('td').eq(13).text().trim().replace('%', ''),
		);

		const deaths = Number.parseInt($el.find('td').eq(17).text().trim(), 10);

		const firstDeaths = Number.parseInt($el.find('td').eq(20).text().trim(), 10);

		const firstDeathsPerRound = Number.parseFloat(
			$el.find('td').eq(11).text().trim(),
		);

		const firstKills = Number.parseInt($el.find('td').eq(19).text().trim(), 10);

		const firstKillsPerRound = Number.parseFloat($el.find('td').eq(10).text().trim());

		const headshotPercentage = Number.parseFloat(
			$el.find('td').eq(12).text().trim().replace('%', ''),
		);

		const killDeathRatio = Number.parseFloat($el.find('td').eq(5).text().trim());

		const kills = Number.parseInt($el.find('td').eq(16).text().trim(), 10);

		const killsPerRound = Number.parseFloat($el.find('td').eq(8).text().trim());

		const maxKills = Number.parseInt($el.find('td').eq(15).text().trim(), 10);

		const org = $el.find('.stats-player-country').text().trim() || null;

		const player = $el
			.find('.mod-player div[style*="font-weight: 700"]')
			.text()
			.trim();

		const rating = Number.parseFloat($el.find('td').eq(3).text().trim());

		const rounds = Number.parseInt($el.find('td').eq(2).text().trim(), 10);

		const url = new URL($el.find('.mod-player a').attr('href') || '', BASE_VLR_URL)
			.href;

		stats.push({
			agents,
			assists,
			assistsPerRound,
			averageCombatScore,
			averageDamagePerRound,
			clutchSuccessPercentage,
			deaths,
			firstDeaths,
			firstDeathsPerRound,
			firstKills,
			firstKillsPerRound,
			headshotPercentage,
			killDeathRatio,
			kills,
			killsPerRound,
			maxKills,
			org,
			player,
			rating,
			rounds,
			url,
		});
	}

	return stats;
}
