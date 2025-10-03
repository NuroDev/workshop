import type { StatSchema } from '@valor/schema';
import type { z } from 'zod';

import { BASE_VLR_URL } from './constants';
import {
	eq,
	getAttribute,
	getText,
	map,
	parseHtml,
	querySelector,
	querySelectorAll,
} from './utils/dom';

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
	const doc = parseHtml(html);

	const stats: Array<z.infer<typeof StatSchema>> = [];
	const elements = querySelectorAll(doc, 'table.wf-table tbody tr');

	for (const element of elements) {
		const agentImgs = querySelectorAll(element, '.mod-agents img');
		const agents = map(agentImgs, (img) => {
			const src = getAttribute(img, 'src') || '';
			return src.split('/').pop()?.replace('.png', '') || '';
		});

		const tds = querySelectorAll(element, 'td');

		const assists = Number.parseInt(getText(eq(tds, 18) || tds[0]), 10);
		const assistsPerRound = Number.parseFloat(getText(eq(tds, 9) || tds[0]));
		const averageCombatScore = Number.parseFloat(getText(eq(tds, 4) || tds[0]));
		const averageDamagePerRound = Number.parseFloat(getText(eq(tds, 7) || tds[0]));
		const clutchSuccessPercentage = Number.parseFloat(
			getText(eq(tds, 13) || tds[0]).replace('%', ''),
		);
		const deaths = Number.parseInt(getText(eq(tds, 17) || tds[0]), 10);
		const firstDeaths = Number.parseInt(getText(eq(tds, 20) || tds[0]), 10);
		const firstDeathsPerRound = Number.parseFloat(getText(eq(tds, 11) || tds[0]));
		const firstKills = Number.parseInt(getText(eq(tds, 19) || tds[0]), 10);
		const firstKillsPerRound = Number.parseFloat(getText(eq(tds, 10) || tds[0]));
		const headshotPercentage = Number.parseFloat(
			getText(eq(tds, 12) || tds[0]).replace('%', ''),
		);
		const killDeathRatio = Number.parseFloat(getText(eq(tds, 5) || tds[0]));
		const kills = Number.parseInt(getText(eq(tds, 16) || tds[0]), 10);
		const killsPerRound = Number.parseFloat(getText(eq(tds, 8) || tds[0]));
		const maxKills = Number.parseInt(getText(eq(tds, 15) || tds[0]), 10);

		const orgEl = querySelector(element, '.stats-player-country');
		const org = orgEl ? getText(orgEl) || null : null;

		const playerDivs = querySelectorAll(element, '.mod-player div');
		const playerDiv = playerDivs.find((div) =>
			getAttribute(div, 'style')?.includes('font-weight: 700'),
		);
		const player = playerDiv ? getText(playerDiv) : '';

		const rating = Number.parseFloat(getText(eq(tds, 3) || tds[0]));
		const rounds = Number.parseInt(getText(eq(tds, 2) || tds[0]), 10);

		const playerLinkEl = querySelector(element, '.mod-player a');
		const href = playerLinkEl ? getAttribute(playerLinkEl, 'href') || '' : '';
		const url = new URL(href, BASE_VLR_URL).href;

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
