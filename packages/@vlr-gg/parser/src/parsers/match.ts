import { Result } from 'better-result';
import type { Document, Element } from 'domhandler';
import type {
	ParsedMatch,
	ParsedMatchMap,
	ParsedMatchStream,
	ParsedPlayerMapStats,
	TeamMapScore,
} from '~/types/match';
import type { ParsedTeam } from '~/types/team';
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
} from '~/utils/dom';
import {
	normalizeText,
	normalizeUrl,
	parseDuration,
	parseVlrTimestamp,
} from '~/utils/shared';

/**
 * Parses a VLR.gg match detail page HTML into a {@link ParsedMatch}.
 *
 * Extracts header info (teams, scores, status, patch, schedule),
 * per-map results (scores, half-side breakdowns, overtime), and
 * individual player stats for each map.
 *
 * @param html - The raw HTML string of the match detail page.
 * @param matchId - The VLR.gg match ID (used for URL construction).
 * @param [slug] - The URL slug (e.g. `'mibr-vs-furia'`).
 *
 * @returns A {@link Result} containing the parsed match detail, or an error.
 */
export function parseMatch(
	html: string,
	matchId: number,
	slug?: string,
): Result<ParsedMatch, Error> {
	try {
		const doc = parseHtml(html);

		// Header
		const header = querySelector(doc, 'div.match-header');
		if (!header) {
			return Result.err(new Error('Match header not found'));
		}

		// Event ID
		const eventLink = querySelector(doc, 'a.match-header-event');
		const eventHref = eventLink ? getAttribute(eventLink, 'href') : undefined;
		const eventId = eventHref
			? (extractIdFromUrl(eventHref) ?? undefined)
			: undefined;

		// Event metadata
		let eventLogo: string | undefined;
		let eventName: string | undefined;
		let eventSeries: string | undefined;
		if (eventLink) {
			const eventImg = querySelector(eventLink, 'img');
			eventLogo = normalizeUrl(getAttribute(eventImg, 'src')) ?? undefined;

			// Event series is in a specifically-classed div — extract it first
			const seriesDiv = querySelector(eventLink, 'div.match-header-event-series');
			eventSeries = normalizeText(getText(seriesDiv)) || undefined;

			// Event name is in the first non-series div inside the container div
			// Structure: <a><img/><div><div style="font-weight:700">Name</div><div class="...series">Series</div></div></a>
			const allDivs = querySelectorAll(eventLink, 'div');
			for (const div of allDivs) {
				const cls = getAttribute(div, 'class') ?? '';
				if (cls.includes('match-header-event-series')) continue;

				// Skip the container div whose text includes the series text
				const text = normalizeText(getText(div));
				if (text && (!eventSeries || !text.includes(eventSeries))) {
					eventName = text;
					break;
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
		const rawScheduledAt = dateEl ? getAttribute(dateEl, 'data-utc-ts') : undefined;
		const scheduledAt = parseVlrTimestamp(rawScheduledAt);

		// Teams
		const team1Link = querySelector(header, 'a.match-header-link.mod-1');
		const team2Link = querySelector(header, 'a.match-header-link.mod-2');
		const team1 = parseTeamFromHeader(team1Link);
		const team2 = parseTeamFromHeader(team2Link);
		if (!team1 || !team2) {
			return Result.err(new Error('Could not parse teams from match header'));
		}

		// Match score - completed matches use winner/loser classes, live matches use plain <span>
		// elements in team1:team2 order.
		const scoreWinnerEl = querySelector(header, 'span.match-header-vs-score-winner');
		const scoreLoserEl = querySelector(header, 'span.match-header-vs-score-loser');
		const scoreWinner = parseIntSafe(getText(scoreWinnerEl));
		const scoreLoser = parseIntSafe(getText(scoreLoserEl));

		// For live matches, scores are plain spans inside the spoiler-hidden
		// div (`sp-hide`, with an `sp-alt` "vs." sibling for spoiler mode)
		const vsScore = querySelector(header, 'div.match-header-vs-score');
		let liveScore1: number | undefined;
		let liveScore2: number | undefined;
		if (scoreWinner === undefined && vsScore) {
			const innerScoreDiv = querySelector(vsScore, 'div.match-header-vs-score');
			const spoilerDiv = innerScoreDiv
				? querySelector(innerScoreDiv, 'div.sp-hide')
				: null;
			if (spoilerDiv) {
				const spans = querySelectorAll(spoilerDiv, 'span');
				// Spans are: [score1, colon, score2]
				const nonColonSpans = spans.filter(
					(s) =>
						!getAttribute(s, 'class')?.includes(
							'match-header-vs-score-colon',
						),
				);
				if (nonColonSpans.length >= 2) {
					liveScore1 = parseIntSafe(getText(nonColonSpans[0]));
					liveScore2 = parseIntSafe(getText(nonColonSpans[1]));
				}
			}
		}

		// Determine status from the note
		const noteElement = querySelector(header, 'div.match-header-vs-note');
		const noteText = getText(noteElement).toLowerCase().trim();
		let status: 'upcoming' | 'live' | 'completed' = 'upcoming';
		if (noteText === 'final' || noteText === 'completed') {
			status = 'completed';
		} else if (noteText === 'live') {
			status = 'live';
		} else if (scoreWinner !== undefined) {
			status = 'completed';
		}

		let scoreTeam1 = liveScore1;
		let scoreTeam2 = liveScore2;

		// Maps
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

			const mapData = parseMapGame({ gameEl, mapNumber: i + 1, team1, team2 });
			if (!mapData) continue;

			maps.push(mapData);

			// Count map wins
			if (
				mapData.team1Score.total !== undefined &&
				mapData.team2Score.total !== undefined
			) {
				if (mapData.team1Score.total > mapData.team2Score.total) {
					team1MapWins++;
				} else if (mapData.team2Score.total > mapData.team1Score.total) {
					team2MapWins++;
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

		// Best of — parse from "bo3"/"bo5" note in header
		let bestOf: number | undefined;
		if (vsScore) {
			const noteEls = querySelectorAll(vsScore, 'div.match-header-vs-note');
			for (const noteEl of noteEls) {
				const text = getText(noteEl).trim();
				const boMatch = text.match(/^bo(\d+)$/i);
				if (boMatch?.[1]) {
					bestOf = Number.parseInt(boMatch[1], 10);
					break;
				}
			}
		}

		return Result.ok({
			bestOf,
			eventId,
			eventLogo,
			eventName,
			eventSeries,
			id: matchId,
			maps,
			patch,
			scheduledAt,
			status,
			streams: parseMatchStreams(doc),
			team1: {
				...team1,
				score: scoreTeam1,
			},
			team2: {
				...team2,
				score: scoreTeam2,
			},
			url: normalizeUrl(`/${matchId}/${slug ?? ''}`) ?? `/${matchId}/${slug ?? ''}`,
		});
	} catch (error) {
		return Result.err(
			error instanceof Error ? error : new Error('Failed to parse match detail'),
		);
	}
}

/**
 * Parses team info (ID, name, logo, URL) from a match header link element.
 *
 * @param linkEl - The `a.match-header-link` element, or `null`.
 *
 * @returns The parsed {@link ParsedTeam}, or `null` if the element is missing or invalid.
 */
export function parseTeamFromHeader(linkEl: Element | null): ParsedTeam | null {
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
		logo: normalizeUrl(logo),
		name,
		url: normalizeUrl(href),
	};
}

/**
 * Parses the stream links from a match detail page.
 *
 * Only the server-rendered streams inside `div.match-streams` are
 * extracted; streams collapsed behind the "MORE STREAMS" button are
 * JS-hydrated and never present in the raw HTML. Handles both markup
 * shapes: an embed card with a nested external anchor, and a direct
 * anchor card.
 *
 * @param doc - The parsed match detail {@link Document}.
 *
 * @returns The visible streams in document order, or an empty array if none.
 */
export function parseMatchStreams(doc: Document): Array<ParsedMatchStream> {
	const section = querySelector(doc, 'div.match-streams');
	if (!section) return [];

	const container = querySelector(section, 'div.match-streams-container');
	if (!container) return [];

	const streams = new Array<ParsedMatchStream>();
	for (const entry of getChildren(container)) {
		const nameEl = querySelector(entry, 'div.match-streams-btn-embed');
		const name = normalizeText(
			getText(nameEl ? querySelector(nameEl, 'span') : null),
		);

		// Embed cards keep the real URL on a nested external anchor; direct
		// cards are anchors themselves.
		const externalAnchor = querySelector(entry, 'a.match-streams-btn-external');
		const url = getAttribute(externalAnchor ?? entry, 'href');

		if (name && url) streams.push({ name, url });
	}

	return streams;
}

/**
 * Parses a single map's data from a `div.vm-stats-game` element.
 *
 * Extracts map name, duration, team scores (including half-side and
 * overtime breakdowns), and per-player stats from the overview tables.
 *
 * @param options - The map element, its 1-based map number, and both teams' parsed info.
 *
 * @returns The parsed {@link ParsedMatchMap}, or `null` if the header is missing.
 */
export function parseMapGame({
	gameEl,
	mapNumber,
	team1,
	team2,
}: {
	gameEl: Element;
	mapNumber: number;
	team1: ParsedTeam;
	team2: ParsedTeam;
}): ParsedMatchMap | null {
	const headerEl = querySelector(gameEl, 'div.vm-stats-game-header');
	if (!headerEl) return null;

	// Map name and duration
	const mapEl = querySelector(headerEl, 'div.map');
	const rawMapName = mapEl
		? normalizeText(getText(querySelector(mapEl, 'span')))
		: undefined;
	const mapName = rawMapName?.replace(/ PICK$/i, '').trim() || undefined;

	const durationEl = querySelector(headerEl, 'div.map-duration');
	const duration = parseDuration(
		durationEl ? normalizeText(getText(durationEl)) : undefined,
	);

	// Team scores from header
	const teamDivs = querySelectorAll(headerEl, 'div.team');
	const team1Header = teamDivs[0]; // left team
	const team2Header =
		teamDivs.find((el) => getAttribute(el, 'class')?.includes('mod-right')) ??
		teamDivs[1];

	const team1Score: TeamMapScore = {};
	const team2Score: TeamMapScore = {};

	if (team1Header) {
		const scoreEl = querySelector(team1Header, 'div.score');
		team1Score.total = parseIntSafe(getText(scoreEl));

		// Half scores: mod-t = attack side (T), mod-ct = defense side (CT)
		const tEl = querySelector(team1Header, 'span.mod-t');
		const ctEl = querySelector(team1Header, 'span.mod-ct');
		team1Score.atk = parseIntSafe(getText(tEl));
		team1Score.def = parseIntSafe(getText(ctEl));
	}

	if (team2Header) {
		const scoreEl = querySelector(team2Header, 'div.score');
		team2Score.total = parseIntSafe(getText(scoreEl));

		const tEl = querySelector(team2Header, 'span.mod-t');
		const ctEl = querySelector(team2Header, 'span.mod-ct');
		team2Score.atk = parseIntSafe(getText(tEl));
		team2Score.def = parseIntSafe(getText(ctEl));
	}

	// Calculate OT scores if total > sum of halves
	if (
		team1Score.total !== undefined &&
		team1Score.atk !== undefined &&
		team1Score.def !== undefined
	) {
		const halfSum = team1Score.atk + team1Score.def;
		if (team1Score.total > halfSum) {
			team1Score.ot = team1Score.total - halfSum;
		}
	}
	if (
		team2Score.total !== undefined &&
		team2Score.atk !== undefined &&
		team2Score.def !== undefined
	) {
		const halfSum = team2Score.atk + team2Score.def;
		if (team2Score.total > halfSum) {
			team2Score.ot = team2Score.total - halfSum;
		}
	}

	// Normalize OT symmetry: if one team has OT, the other should default to 0
	if (team1Score.ot !== undefined && team2Score.ot === undefined) {
		team2Score.ot = 0;
	} else if (team2Score.ot !== undefined && team1Score.ot === undefined) {
		team1Score.ot = 0;
	}

	// Player stats — two overview tables per map (one per team)
	const tables = querySelectorAll(gameEl, 'div.ovw-table');
	const playerStats = new Array<ParsedPlayerMapStats>();

	for (let tableIdx = 0; tableIdx < tables.length; tableIdx++) {
		const table = tables[tableIdx];
		if (!table) continue;

		const teamForTable = tableIdx === 0 ? team1 : team2;
		const rows = querySelectorAll(table, 'div.ovw-row');

		// Skip the mod-head header row (it has no player cell)
		for (const row of rows) {
			const playerCell = querySelector(row, 'div.ovw-cell.mod-player');
			if (!playerCell) continue;

			const stat = parsePlayerStatRow(row, teamForTable);
			if (stat) playerStats.push(stat);
		}
	}

	return {
		duration,
		mapName,
		mapNumber,
		playerStats,
		team1Score,
		team2Score,
	};
}

/**
 * Parses a single player's stats from an overview row in a map overview.
 *
 * Reads player ID, name, agent, and stat values (ACS, K, D, A, +/-,
 * KAST, ADR, HS%, FK, FD) from the `mod-both` spans, locating each
 * stat cell by its `data-col` attribute.
 *
 * @param row - The `div.ovw-row` element containing the player's stats.
 * @param team - The team this player belongs to.
 *
 * @returns The parsed {@link ParsedPlayerMapStats}, or `null` if the row is invalid.
 */
export function parsePlayerStatRow(
	row: Element,
	team: ParsedTeam,
): ParsedPlayerMapStats | null {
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
	const agentCell = querySelector(row, 'div.ovw-agents');
	const agentImg = agentCell ? querySelector(agentCell, 'img') : null;
	const agent = agentImg
		? (getAttribute(agentImg, 'title') ?? getAttribute(agentImg, 'alt'))
		: undefined;

	// Stat cells carry a data-col attribute: plain stats sit on
	// div.ovw-cell, while K/D/A sit on span.ovw-kda-stat inside the
	// combined KDA cell. Both hold per-side spans, so [data-col="…"]
	// resolves either shape.
	const getStatValue = (col: string): number | undefined => {
		const cell = querySelector(row, `[data-col="${col}"]`);
		if (!cell) return undefined;
		// Get the "mod-both" value (total, not per-side)
		const bothEl = querySelector(cell, 'span.mod-both');
		if (bothEl) return parseNumber(getText(bothEl));
		// Fallback: just get text from the stat square
		const sqEl = querySelector(cell, 'span.stats-sq');
		return sqEl ? parseNumber(getText(sqEl)) : undefined;
	};

	return {
		acs: getStatValue('acs'),
		adr: getStatValue('adr'),
		agent,
		assists: getStatValue('assists'),
		deaths: getStatValue('deaths'),
		firstDeaths: getStatValue('fd'),
		firstKills: getStatValue('fb'),
		hsPercent: getStatValue('hsp'),
		kast: getStatValue('kast'),
		kills: getStatValue('kills'),
		playerId,
		playerName,
		playerUrl: normalizeUrl(playerHref),
		plusMinus: getStatValue('kd-diff'),
		teamId: team.id,
	};
}
