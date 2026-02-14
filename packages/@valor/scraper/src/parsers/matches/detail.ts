import { Result } from 'better-result';
import type { Element } from 'domhandler';

import {
	extractIdFromUrl,
	getAttribute,
	getChildren,
	getText,
	parseHtml,
	parseIntSafe,
	parseNumber,
	querySelector,
	querySelectorAll,
} from '~/dom';
import { normalizeText } from '~/parsers/shared';
import type {
	ParsedMatchDetail,
	ParsedMatchMap,
	ParsedPlayerMapStats,
	ParsedTeam,
} from '~/types';

/**
 * Parses a VLR.gg match detail page HTML into a {@link ParsedMatchDetail}.
 *
 * Extracts header info (teams, event, scores, status, patch, schedule),
 * per-map results (scores, half-side breakdowns, overtime), and
 * individual player stats for each map.
 *
 * @param html - The raw HTML string of the match detail page.
 * @param matchId - The VLR.gg match ID (used for URL construction).
 *
 * @returns A {@link Result} containing the parsed match detail, or an error.
 */
export function parseMatchDetail(
	html: string,
	matchId: number,
): Result<ParsedMatchDetail, Error> {
	try {
		const doc = parseHtml(html);

		// ─── Header ──────────────────────────────────────────────
		const header = querySelector(doc, 'div.match-header');
		if (!header) {
			return Result.err(new Error('Match header not found'));
		}

		// Event
		const eventLink = querySelector(header, 'a.match-header-event');
		const eventHref = getAttribute(eventLink, 'href') ?? '';
		const eventId = extractIdFromUrl(eventHref) ?? undefined;
		// The event name is in the first nested div (not the series div)
		// Structure: <a><img><div><div>NAME</div><div class="match-header-event-series">...</div></div></a>
		let eventName: string | undefined;
		if (eventLink) {
			const outerDiv = querySelector(eventLink, 'div');
			if (outerDiv) {
				const innerDivs = getChildren(outerDiv);
				const nameDiv = innerDivs[0];
				if (nameDiv) {
					eventName = normalizeText(getText(nameDiv));
				}
			}
		}

		// Patch
		const headerDate = querySelector(header, 'div.match-header-date');
		let patch: string | undefined;
		if (headerDate) {
			const dateText = getText(headerDate);
			const patchMatch = dateText.match(/Patch\s+([\d.]+)/);
			if (patchMatch?.[1]) patch = patchMatch[1];
		}

		// Scheduled date
		const dateEl = querySelector(header, 'div.moment-tz-convert');
		const scheduledAt = dateEl ? getAttribute(dateEl, 'data-utc-ts') : undefined;

		// Teams
		const team1Link = querySelector(header, 'a.match-header-link.mod-1');
		const team2Link = querySelector(header, 'a.match-header-link.mod-2');
		const team1 = parseTeamFromHeader(team1Link);
		const team2 = parseTeamFromHeader(team2Link);

		if (!team1 || !team2) {
			return Result.err(new Error('Could not parse teams from match header'));
		}

		// Match score
		const scoreWinnerEl = querySelector(header, 'span.match-header-vs-score-winner');
		const scoreLoserEl = querySelector(header, 'span.match-header-vs-score-loser');
		// Need to figure out which team won
		const scoreWinner = parseIntSafe(getText(scoreWinnerEl));
		const scoreLoser = parseIntSafe(getText(scoreLoserEl));

		// Determine status from the note
		const noteEl = querySelector(header, 'div.match-header-vs-note');
		const noteText = getText(noteEl).toLowerCase().trim();
		let status: 'upcoming' | 'live' | 'completed' = 'upcoming';
		if (noteText === 'final' || noteText === 'completed') {
			status = 'completed';
		} else if (noteText === 'live') {
			status = 'live';
		} else if (scoreWinner !== undefined) {
			status = 'completed';
		}

		// Figure out which team is winner/loser for score assignment
		// The winner score is always displayed first (left side)
		// Check if team1's link has any "winner" indication
		// We look at the score containers more carefully
		const vsScore = querySelector(header, 'div.match-header-vs-score');
		let scoreTeam1 = scoreWinner;
		let scoreTeam2 = scoreLoser;

		// If the loser score comes first in DOM, swap
		// Actually, VLR always shows winner:loser, and team1 is always on the left.
		// We need to check which team won by looking at game headers
		// For simplicity, let's look at it differently:
		// The score is always winner:loser in the header, but we need to know
		// which team is the winner. Let's check the nested score div.
		if (vsScore && scoreWinner !== undefined && scoreLoser !== undefined) {
			// We need to determine which team won.
			// Look at the individual map scores to determine this.
			// For now, let's check the class on the score elements or surrounding elements.
			// Actually, let's just count map wins from the game headers below.
			// We'll fix this after parsing maps.
		}

		// ─── Maps ────────────────────────────────────────────────
		const _mapNavItems = querySelectorAll(doc, 'div.vm-stats-gamesnav-item');
		const gameElements = querySelectorAll(doc, 'div.vm-stats-game');

		const maps = new Array<ParsedMatchMap>();
		let team1MapWins = 0;
		let team2MapWins = 0;

		// Filter out "all" and only get individual map game elements
		const perMapGames = gameElements.filter((el) => {
			const gameId = getAttribute(el, 'data-game-id');
			return gameId && gameId !== 'all';
		});

		for (let i = 0; i < perMapGames.length; i++) {
			const gameEl = perMapGames[i];
			if (!gameEl) continue;

			const mapData = parseMapGame(gameEl, i + 1, team1, team2);
			if (mapData) {
				maps.push(mapData);

				// Count map wins
				if (
					mapData.scoreTeam1 !== undefined &&
					mapData.scoreTeam2 !== undefined
				) {
					if (mapData.scoreTeam1 > mapData.scoreTeam2) {
						team1MapWins++;
					} else if (mapData.scoreTeam2 > mapData.scoreTeam1) {
						team2MapWins++;
					}
				}
			}
		}

		// Now fix the overall score assignment
		if (scoreWinner !== undefined && scoreLoser !== undefined) {
			if (team1MapWins >= team2MapWins) {
				scoreTeam1 = scoreWinner;
				scoreTeam2 = scoreLoser;
			} else {
				scoreTeam1 = scoreLoser;
				scoreTeam2 = scoreWinner;
			}
		}

		// Best of — infer from total maps played or the score note
		const bestOf = maps.length > 0 ? maps.length : undefined;

		const _url = `/${matchId}/${extractSlugFromHref(eventHref, matchId)}`;

		return Result.ok({
			bestOf,
			eventId,
			eventName,
			eventUrl: eventHref || undefined,
			id: matchId,
			maps,
			patch,
			scheduledAt,
			scoreTeam1,
			scoreTeam2,
			status,
			team1,
			team2,
			url: `/${matchId}/`,
		});
	} catch (error) {
		return Result.err(
			error instanceof Error ? error : new Error('Failed to parse match detail'),
		);
	}
}

/**
 * Extracts the slug segment from a VLR.gg href given a known match ID.
 *
 * @param href - The full href string.
 * @param matchId - The numeric match ID to locate within the href.
 *
 * @returns The slug string, or an empty string if not found.
 */
function extractSlugFromHref(href: string, matchId: number): string {
	const match = href.match(new RegExp(`/${matchId}/(.+?)(?:/|$)`));
	return match?.[1] ?? '';
}

/**
 * Parses team info (ID, name, logo, URL) from a match header link element.
 *
 * @param linkEl - The `a.match-header-link` element, or `null`.
 *
 * @returns The parsed {@link ParsedTeam}, or `null` if the element is missing or invalid.
 */
function parseTeamFromHeader(linkEl: Element | null): ParsedTeam | null {
	if (!linkEl) return null;

	const href = getAttribute(linkEl, 'href') ?? '';
	const id = extractIdFromUrl(href);
	if (!id) return null;

	const nameEl = querySelector(linkEl, 'div.wf-title-med');
	const name = normalizeText(getText(nameEl));

	const imgEl = querySelector(linkEl, 'img');
	const logo = getAttribute(imgEl, 'src');

	return {
		id,
		logo,
		name,
		url: href,
	};
}

/**
 * Parses a single map's data from a `div.vm-stats-game` element.
 *
 * Extracts map name, duration, team scores (including half-side and
 * overtime breakdowns), and per-player stats from the overview tables.
 *
 * @param gameEl - The `div.vm-stats-game` element for this map.
 * @param mapNumber - The 1-based map number in the series.
 * @param team1 - The first team's parsed info.
 * @param team2 - The second team's parsed info.
 *
 * @returns The parsed {@link ParsedMatchMap}, or `null` if the header is missing.
 */
function parseMapGame(
	gameEl: Element,
	mapNumber: number,
	team1: ParsedTeam,
	team2: ParsedTeam,
): ParsedMatchMap | null {
	const headerEl = querySelector(gameEl, 'div.vm-stats-game-header');
	if (!headerEl) return null;

	// Map name and duration
	const mapEl = querySelector(headerEl, 'div.map');
	const mapName = mapEl
		? normalizeText(getText(querySelector(mapEl, 'span')))
		: undefined;

	const durationEl = querySelector(headerEl, 'div.map-duration');
	const duration = durationEl ? normalizeText(getText(durationEl)) : undefined;

	// Team scores from header
	const teamDivs = querySelectorAll(headerEl, 'div.team');
	const team1Header = teamDivs[0]; // left team
	const team2Header =
		teamDivs.find((el) => getAttribute(el, 'class')?.includes('mod-right')) ??
		teamDivs[1];

	let scoreTeam1: number | undefined;
	let scoreTeam2: number | undefined;
	let scoreTeam1Atk: number | undefined;
	let scoreTeam1Def: number | undefined;
	let scoreTeam1Ot: number | undefined;
	let scoreTeam2Atk: number | undefined;
	let scoreTeam2Def: number | undefined;
	let scoreTeam2Ot: number | undefined;

	if (team1Header) {
		const scoreEl = querySelector(team1Header, 'div.score');
		scoreTeam1 = parseIntSafe(getText(scoreEl));

		// Half scores: mod-t = attack side (T), mod-ct = defense side (CT)
		const tEl = querySelector(team1Header, 'span.mod-t');
		const ctEl = querySelector(team1Header, 'span.mod-ct');
		// For team 1, the first half side depends on the map
		// VLR shows CT and T half scores. We'll store them as-is.
		const tScore = parseIntSafe(getText(tEl));
		const ctScore = parseIntSafe(getText(ctEl));

		// The order in HTML is CT then T, or T then CT based on starting side
		// We just store the raw half scores
		scoreTeam1Atk = tScore;
		scoreTeam1Def = ctScore;
	}

	if (team2Header) {
		const scoreEl = querySelector(team2Header, 'div.score');
		scoreTeam2 = parseIntSafe(getText(scoreEl));

		const tEl = querySelector(team2Header, 'span.mod-t');
		const ctEl = querySelector(team2Header, 'span.mod-ct');
		scoreTeam2Atk = parseIntSafe(getText(tEl));
		scoreTeam2Def = parseIntSafe(getText(ctEl));
	}

	// Calculate OT scores if total > sum of halves
	if (
		scoreTeam1 !== undefined &&
		scoreTeam1Atk !== undefined &&
		scoreTeam1Def !== undefined
	) {
		const halfSum = scoreTeam1Atk + scoreTeam1Def;
		if (scoreTeam1 > halfSum) {
			scoreTeam1Ot = scoreTeam1 - halfSum;
		}
	}
	if (
		scoreTeam2 !== undefined &&
		scoreTeam2Atk !== undefined &&
		scoreTeam2Def !== undefined
	) {
		const halfSum = scoreTeam2Atk + scoreTeam2Def;
		if (scoreTeam2 > halfSum) {
			scoreTeam2Ot = scoreTeam2 - halfSum;
		}
	}

	// Player stats — two tables per map (one per team)
	const tables = querySelectorAll(gameEl, 'table.mod-overview');
	const playerStats = new Array<ParsedPlayerMapStats>();

	for (let tableIdx = 0; tableIdx < tables.length; tableIdx++) {
		const table = tables[tableIdx];
		if (!table) continue;

		const teamForTable = tableIdx === 0 ? team1 : team2;
		const rows = querySelectorAll(table, 'tr');

		// Skip header row (first tr is in thead)
		for (const row of rows) {
			const playerTd = querySelector(row, 'td.mod-player');
			if (!playerTd) continue;

			const stat = parsePlayerStatRow(row, teamForTable);
			if (stat) playerStats.push(stat);
		}
	}

	return {
		duration,
		mapName,
		mapNumber,
		playerStats,
		scoreTeam1,
		scoreTeam1Atk,
		scoreTeam1Def,
		scoreTeam1Ot,
		scoreTeam2,
		scoreTeam2Atk,
		scoreTeam2Def,
		scoreTeam2Ot,
	};
}

/**
 * Parses a single player's stats from a table row in a map overview.
 *
 * Reads player ID, name, agent, and stat values (ACS, K, D, A, +/-,
 * KAST, ADR, HS%, FK, FD) from the `mod-both` spans.
 *
 * @param row - The `<tr>` element containing the player's stats.
 * @param team - The team this player belongs to.
 *
 * @returns The parsed {@link ParsedPlayerMapStats}, or `null` if the row is invalid.
 */
function parsePlayerStatRow(row: Element, team: ParsedTeam): ParsedPlayerMapStats | null {
	// Player name and ID
	const playerLink = querySelector(row, 'a');
	if (!playerLink) return null;

	const playerHref = getAttribute(playerLink, 'href') ?? '';
	const playerId = extractIdFromUrl(playerHref);
	if (!playerId) return null;

	const nameEl =
		querySelector(playerLink, 'div.text-of') ?? querySelector(playerLink, 'div');
	const playerName = normalizeText(getText(nameEl));

	// Agent
	const agentTd = querySelector(row, 'td.mod-agents');
	const agentImg = agentTd ? querySelector(agentTd, 'img') : null;
	const agent = agentImg
		? (getAttribute(agentImg, 'title') ?? getAttribute(agentImg, 'alt'))
		: undefined;

	// Stats - get all stat cells
	const statCells = querySelectorAll(row, 'td.mod-stat');

	// Order: Rating, ACS, K, D, A, +/-, KAST, ADR, HS%, FK, FD, FK+/-
	// We want: ACS (index 1), K (2), D (3), A (4), +/- (5), KAST (6), ADR (7), HS% (8), FK (9), FD (10)
	const getStatValue = (index: number): number | undefined => {
		const cell = statCells[index];
		if (!cell) return undefined;
		// Get the "mod-both" value (total, not per-side)
		const bothEl = querySelector(cell, 'span.mod-both');
		if (bothEl) return parseNumber(getText(bothEl));
		// Fallback: just get text from the stat square
		const sqEl = querySelector(cell, 'span.stats-sq');
		return sqEl ? parseNumber(getText(sqEl)) : undefined;
	};

	const acs = getStatValue(1);
	const kills = getStatValue(2);
	const deaths = getStatValue(3);
	const assists = getStatValue(4);
	const plusMinus = getStatValue(5);
	const kast = getStatValue(6);
	const adr = getStatValue(7);
	const hsPercent = getStatValue(8);
	const firstKills = getStatValue(9);
	const firstDeaths = getStatValue(10);

	return {
		acs,
		adr,
		agent,
		assists,
		deaths,
		firstDeaths,
		firstKills,
		hsPercent,
		kast,
		kills,
		playerId,
		playerName,
		plusMinus,
		teamId: team.id,
	};
}
