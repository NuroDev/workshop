import type { z } from 'zod';

import { BASE_VLR_URL } from '~/constants';
import type {
	EventSchema,
	LiveMatchSchema,
	MatchSchema,
	MatchTeamSchema,
	NewsSchema,
	RankingSchema,
	RankingsRegionEnum,
	StatSchema,
	StatsRegionEnum,
	StatsTimespanSchema,
} from '~/schemas';
import {
	eq,
	filter,
	first,
	getAttribute,
	getText,
	map,
	parseHtml,
	querySelector,
	querySelectorAll,
	removeChildren,
} from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getCompletedEvents(): Promise<Array<z.infer<typeof EventSchema>>> {
	const eventsUrl = new URL('/events', BASE_VLR_URL);
	const response = await fetch(eventsUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const doc = parseHtml(html);

	const events: Array<z.infer<typeof EventSchema>> = [];

	// Find parent of the completed label, then find all event items
	const completedLabel = querySelector(doc, 'div.wf-label.mod-large.mod-completed');
	if (!completedLabel || !completedLabel.parent) return events;

	const elements = querySelectorAll([completedLabel.parent], 'a.wf-card.event-item');
	for (const element of elements) {
		// TODO(@nurodev): Add date parsing
		const datesEl = querySelector(element, '.event-item-desc-item.mod-dates');
		const dates = datesEl ? getText(removeChildren(datesEl)) : '';

		const prizeEl = querySelector(element, '.event-item-desc-item.mod-prize');
		const prize = prizeEl ? getText(removeChildren(prizeEl)) : '';

		const flagEl = querySelector(
			element,
			'.event-item-desc-item.mod-location i.flag',
		);
		const region = flagEl
			? getAttribute(flagEl, 'class')?.split(' ')[1]?.replace('mod-', '') || ''
			: '';

		const statusEl = querySelector(element, '.event-item-desc-item-status');
		const status = statusEl ? getText(statusEl) : '';

		const imgEl = querySelector(element, '.event-item-thumb img');
		const thumbSrc = imgEl ? getAttribute(imgEl, 'src') || '' : '';
		const thumbnailUrl = thumbSrc.startsWith('//') ? `https:${thumbSrc}` : thumbSrc;

		const titleEl = querySelector(element, '.event-item-title');
		const title = titleEl ? getText(titleEl) : '';

		const href = getAttribute(element, 'href') || '';
		const url = new URL(href, BASE_VLR_URL).href;

		events.push({
			dates,
			prize,
			region,
			status,
			thumbnailUrl,
			title,
			url,
		});
	}

	return events;
}

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getUpcomingEvents(): Promise<Array<z.infer<typeof EventSchema>>> {
	const eventsUrl = new URL('/events', BASE_VLR_URL);
	const response = await fetch(eventsUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const doc = parseHtml(html);

	const events: Array<z.infer<typeof EventSchema>> = [];

	// Find parent of the upcoming label, then find all event items
	const upcomingLabel = querySelector(doc, 'div.wf-label.mod-large.mod-upcoming');
	if (!upcomingLabel || !upcomingLabel.parent) return events;

	const elements = querySelectorAll([upcomingLabel.parent], 'a.wf-card.event-item');

	for (const element of elements) {
		const datesEl = querySelector(element, '.event-item-desc-item.mod-dates');
		const dates = datesEl ? getText(removeChildren(datesEl)) : '';

		const prizeEl = querySelector(element, '.event-item-desc-item.mod-prize');
		const prize = prizeEl ? getText(removeChildren(prizeEl)) : '';

		const flagEl = querySelector(
			element,
			'.event-item-desc-item.mod-location i.flag',
		);
		const region = flagEl
			? getAttribute(flagEl, 'class')?.split(' ')[1]?.replace('mod-', '') || ''
			: '';

		const statusEl = querySelector(element, '.event-item-desc-item-status');
		const status = statusEl ? getText(statusEl) : '';

		const imgEl = querySelector(element, '.event-item-thumb img');
		const thumbSrc = imgEl ? getAttribute(imgEl, 'src') || '' : '';
		const thumbnailUrl = thumbSrc.startsWith('//') ? `https:${thumbSrc}` : thumbSrc;

		const titleEl = querySelector(element, '.event-item-title');
		const title = titleEl ? getText(titleEl) : '';

		const href = getAttribute(element, 'href') || '';
		const url = new URL(href, BASE_VLR_URL).href;

		events.push({
			dates,
			prize,
			region,
			status,
			thumbnailUrl,
			title,
			url,
		});
	}

	return events;
}

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getLiveScores(): Promise<Array<z.infer<typeof LiveMatchSchema>>> {
	const matchesUrl = new URL('/matches', BASE_VLR_URL);
	const response = await fetch(matchesUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const doc = parseHtml(html);

	const matches: Array<z.infer<typeof LiveMatchSchema>> = [];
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

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getMatchResults(): Promise<Array<z.infer<typeof MatchSchema>>> {
	const matchesUrl = new URL('/matches/results', BASE_VLR_URL);
	const response = await fetch(matchesUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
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

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getUpcomingMatches(): Promise<Array<z.infer<typeof MatchSchema>>> {
	const matchesUrl = new URL('/matches', BASE_VLR_URL);
	const response = await fetch(matchesUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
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

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getNewsArticles(): Promise<Array<z.infer<typeof NewsSchema>>> {
	const newsUrl = new URL('/news', BASE_VLR_URL);
	const response = await fetch(newsUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const doc = parseHtml(html);

	const articles: Array<z.infer<typeof NewsSchema>> = [];
	const elements = querySelectorAll(doc, 'a.wf-module-item');

	for (const element of elements) {
		// Find the content div with flex: 1 style
		const allDivs = querySelectorAll(element, 'div');
		const contentDiv = allDivs.find((div) =>
			getAttribute(div, 'style')?.includes('flex: 1'),
		);

		if (!contentDiv) continue;

		const metaEl = querySelector(contentDiv, '.ge-text-light');
		const metaText = metaEl ? getText(metaEl) : '';
		const metaParts = metaText.split('•').map((s) => s.trim());

		const author = metaParts.length > 2 ? metaParts[2].replace('by ', '').trim() : '';
		const date = metaParts.length > 1 ? metaParts[1].trim() : '';

		const contentDivs = querySelectorAll(contentDiv, 'div');
		const titleDiv = eq(contentDivs, 0);
		const title = titleDiv ? getText(titleDiv) : '';

		const descDiv = eq(contentDivs, 1);
		const description = descDiv ? getText(descDiv) : '';

		const href = getAttribute(element, 'href') || '';
		const url = new URL(href, BASE_VLR_URL).href;

		articles.push({
			author,
			date,
			description,
			title,
			url,
		});
	}

	return articles;
}

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getRankings(
	region: z.infer<typeof RankingsRegionEnum>,
): Promise<Array<z.infer<typeof RankingSchema>>> {
	const rankingsUrl = new URL(`/rankings/${region}`, BASE_VLR_URL);
	const response = await fetch(rankingsUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const doc = parseHtml(html);

	const rankings: Array<z.infer<typeof RankingSchema>> = [];
	const elements = querySelectorAll(doc, 'tr.wf-card');

	for (const element of elements) {
		const countryEl = querySelector(element, '.rank-item-team-country');
		const country = countryEl ? getText(countryEl) : '';

		const logoEl = querySelector(element, '.rank-item-team img');
		const logoSrc = logoEl ? getAttribute(logoEl, 'src') || '' : '';
		const logoUrl = logoSrc.startsWith('//') ? `https:${logoSrc}` : logoSrc;

		const rankEl = querySelector(element, '.rank-item-rank a');
		const rank = rankEl ? Number.parseInt(getText(rankEl), 10) : 0;

		const ratingEl = querySelector(element, '.rank-item-rating a');
		const rating = ratingEl ? Number.parseInt(getText(ratingEl), 10) : 0;

		const teamDivs = querySelectorAll(element, '.rank-item-team div');
		const teamDiv = first(teamDivs);
		const team = teamDiv ? getText(removeChildren(teamDiv)).replace(/\s+/g, ' ') : '';

		const teamLinkEl = querySelector(element, '.rank-item-team a');
		const href = teamLinkEl ? getAttribute(teamLinkEl, 'href') || '' : '';
		const url = new URL(href, BASE_VLR_URL).href;

		rankings.push({
			country,
			logoUrl,
			rank,
			rating,
			team,
			url,
		});
	}

	return rankings;
}

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getStats(
	region: z.infer<typeof StatsRegionEnum>,
	timespan: z.infer<typeof StatsTimespanSchema>,
): Promise<Array<z.infer<typeof StatSchema>>> {
	const statsUrl = new URL('/stats', BASE_VLR_URL);
	statsUrl.searchParams.set('agent', 'all');
	statsUrl.searchParams.set('country', 'all');
	statsUrl.searchParams.set('event_group_id', 'all');
	statsUrl.searchParams.set('event_id', 'all');
	statsUrl.searchParams.set('map_id', 'all');
	statsUrl.searchParams.set('min_rating', '1550');
	statsUrl.searchParams.set('min_rounds', '200');
	statsUrl.searchParams.set('region', region);
	statsUrl.searchParams.set('timespan', timespan);

	const response = await fetch(statsUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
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
