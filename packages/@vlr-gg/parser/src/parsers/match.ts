import { Result } from 'better-result';
import type { Document, Element } from 'domhandler';

import type {
	MatchStatus,
	MatchVetoAction,
	ParsedMapRound,
	ParsedMatch,
	ParsedMatchMap,
	ParsedMatchStream,
	ParsedPlayerMapStats,
	RoundWinMethod,
	TeamMapScore,
} from '#/types/match.ts';
import type { ParsedTeam } from '#/types/team.ts';
import {
	extractIdFromUrl,
	getAttribute,
	getChildren,
	getText,
	hasClass,
	parseHtml,
	parseIntSafe,
	parseNumber,
	querySelector,
	querySelectorAll,
} from '#/utils/dom.ts';
import {
	normalizeText,
	normalizeUrl,
	parseDuration,
	parseVlrTimestamp,
} from '#/utils/shared.ts';

/**
 * Parses a VLR.gg match detail page HTML into a {@link ParsedMatch}.
 *
 * Extracts header info (teams, scores, status, patch, schedule),
 * per-map results (scores, half-side breakdowns, overtime), and
 * individual player stats for each map.
 *
 * @param html - The raw HTML string of the match detail page.
 * @param matchId - The VLR.gg match ID (used for URL construction).
 * @param [slug] - The URL slug (for example, `'mibr-vs-furia'`).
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

			// Event series is in a specifically-classed div, so extract it first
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

		// Match score. The spans inside the spoiler-hidden div (`sp-hide`,
		// with an `sp-alt` "vs." sibling for spoiler mode) render in team
		// order on every match state; completed matches only add winner/loser
		// classes to whichever side won. Assignment is therefore positional,
		// which also keeps 0-map walkovers (forfeits) correct.
		const scoreWinnerEl = querySelector(header, 'span.match-header-vs-score-winner');
		const hasDecidedScore = parseIntSafe(getText(scoreWinnerEl)) !== undefined;

		const vsScore = querySelector(header, 'div.match-header-vs-score');
		let scoreTeam1: number | undefined;
		let scoreTeam2: number | undefined;
		if (vsScore) {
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
					scoreTeam1 = parseIntSafe(getText(nonColonSpans[0]));
					scoreTeam2 = parseIntSafe(getText(nonColonSpans[1]));
				}
			}
		}

		// Status and best-of from the header notes. Note order varies by match
		// state (completed: ["final", "Bo3"]; upcoming: [countdown, "Bo3"])
		// and the countdown renders as a <span>, so classify every note by
		// content instead of trusting position or element tag.
		const noteTexts = querySelectorAll(header, '.match-header-vs-note').map((el) =>
			normalizeText(getText(el)),
		);
		const { bestOf, status: noteStatus } = classifyMatchNotes(noteTexts);
		// Winner/loser-classed score spans mean a decided match even when no
		// status note was recognized.
		const status: MatchStatus =
			noteStatus ?? (hasDecidedScore ? 'completed' : 'upcoming');

		// Maps
		const _mapNavItems = querySelectorAll(doc, 'div.vm-stats-gamesnav-item');
		const gameElements = querySelectorAll(doc, 'div.vm-stats-game');

		const maps = new Array<ParsedMatchMap>();

		// Filter out "all" and only get individual map game elements
		const perMapGames = gameElements.filter((el) => {
			const gameId = getAttribute(el, 'data-game-id');
			return gameId && gameId !== 'all';
		});

		for (let i = 0; i < perMapGames.length; i++) {
			const gameEl = perMapGames[i];
			if (!gameEl) continue;

			const mapData = parseMapGame({ gameEl, mapNumber: i + 1, team1, team2 });
			if (mapData) maps.push(mapData);
		}

		// Team tags (shorts) from the first map that carries them
		const { team1Tag, team2Tag } = parseTeamTags(perMapGames);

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
				tag: team1Tag,
			},
			team2: {
				...team2,
				score: scoreTeam2,
				tag: team2Tag,
			},
			url: normalizeUrl(`/${matchId}/${slug ?? ''}`) ?? `/${matchId}/${slug ?? ''}`,
			vetoes: parseMatchVetoes(doc),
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
 * Classifies the match header vs-notes into a best-of value and a status.
 *
 * Note order varies by match state (completed pages render `["final",
 * "Bo3"]`, upcoming ones `[countdown, "Bo3"]`), so each note is matched
 * by content: a `BoN` label sets the best-of, and status words are
 * detected by substring with terminal states taking precedence.
 *
 * @param notes - The normalized text of every `.match-header-vs-note` element.
 *
 * @returns The best-of value (if any) and the classified status, or a `null`
 * status when no note is recognizable.
 */
export function classifyMatchNotes(notes: Array<string>): {
	bestOf?: number;
	status: MatchStatus | null;
} {
	let bestOf: number | undefined;
	for (const note of notes) {
		const boMatch = note.match(/^bo(\d+)$/i);
		if (boMatch?.[1]) {
			bestOf = Number.parseInt(boMatch[1], 10);
			break;
		}
	}

	// "Postponed" is deliberately not terminal: the match keeps its ID and
	// reschedules, so it stays `upcoming` and pollers pick up the new time.
	const joined = notes.join(' ').toLowerCase();
	let status: MatchStatus | null = null;
	if (joined.includes('forfeit')) {
		status = 'forfeited';
	} else if (joined.includes('cancel')) {
		status = 'cancelled';
	} else if (joined.includes('final') || joined.includes('complet')) {
		status = 'completed';
	} else if (joined.includes('live')) {
		status = 'live';
	}

	return {
		bestOf,
		status,
	};
}

/**
 * Parses the map veto note into structured actions.
 *
 * The note renders as semicolon-separated steps using team shorts, for example
 * `"KRX ban Split; TS pick Haven; Sunset remains"`. Unrecognizable
 * segments are skipped, and a missing note yields an empty array.
 *
 * @param doc - The parsed match detail {@link Document}.
 *
 * @returns The veto steps in page order.
 */
export function parseMatchVetoes(doc: Document): Array<MatchVetoAction> {
	const noteEl = querySelector(doc, 'div.match-header-note');
	if (!noteEl) return [];

	const vetoes = new Array<MatchVetoAction>();
	for (const segment of getText(noteEl).split(';')) {
		const part = normalizeText(segment);
		if (!part) continue;

		const actionMatch = part.match(/^(.+?)\s+(ban|pick)s?\s+(.+)$/i);
		if (actionMatch?.[1] && actionMatch[2] && actionMatch[3]) {
			vetoes.push({
				action: actionMatch[2].toLowerCase() === 'ban' ? 'ban' : 'pick',
				map: actionMatch[3].trim(),
				teamShort: actionMatch[1].trim(),
			});
			continue;
		}

		const remainsMatch = part.match(/^(.+?)\s+remains?$/i);
		if (remainsMatch?.[1]) {
			vetoes.push({ action: 'remains', map: remainsMatch[1].trim() });
		}
	}

	return vetoes;
}

/**
 * Maps a round-strip icon filename to a {@link RoundWinMethod}.
 */
const ROUND_METHOD_BY_ICON: Record<string, RoundWinMethod> = {
	boom: 'detonation',
	defuse: 'defuse',
	elim: 'elimination',
	time: 'time',
};

/**
 * Parses the completed rounds from a map's `div.vlr-rounds` strip.
 *
 * Each round column holds one square per team; the winner's square
 * carries `mod-win` plus a side class (`mod-t` attack / `mod-ct`
 * defense) and a win-method icon. Columns without a `mod-win` square
 * are unplayed (VLR pre-renders the full grid) and are skipped, as is
 * the header column carrying the team shorts.
 *
 * @param gameEl - The `div.vm-stats-game` element for one map.
 *
 * @returns The completed rounds in order, or an empty array.
 */
export function parseMapRounds(gameEl: Element): Array<ParsedMapRound> {
	const roundsEl = querySelector(gameEl, 'div.vlr-rounds');
	if (!roundsEl) return [];

	const rounds = new Array<ParsedMapRound>();
	for (const col of querySelectorAll(roundsEl, 'div.vlr-rounds-row-col')) {
		const roundNumber = parseIntSafe(getText(querySelector(col, 'div.rnd-num')));
		if (roundNumber === undefined) continue;

		const squares = querySelectorAll(col, 'div.rnd-sq');
		const winnerIndex = squares.findIndex((sq) => hasClass(sq, 'mod-win'));
		const winnerSquare = winnerIndex === -1 ? undefined : squares[winnerIndex];
		if (!winnerSquare) continue;

		const side: ParsedMapRound['side'] = hasClass(winnerSquare, 'mod-ct')
			? 'defense'
			: 'attack';

		const iconSrc = getAttribute(querySelector(winnerSquare, 'img'), 'src') ?? '';
		const iconMatch = iconSrc.match(/game\/round\/(\w+)\.webp/);
		const method = iconMatch?.[1]
			? (ROUND_METHOD_BY_ICON[iconMatch[1]] ?? null)
			: null;

		const scoreMatch = getAttribute(col, 'title')?.match(/^(\d+)-(\d+)$/);
		const score =
			scoreMatch?.[1] && scoreMatch[2]
				? {
						team1: Number.parseInt(scoreMatch[1], 10),
						team2: Number.parseInt(scoreMatch[2], 10),
					}
				: null;

		rounds.push({
			method,
			roundNumber,
			score,
			side,
			winner: winnerIndex === 0 ? 'team1' : 'team2',
		});
	}

	return rounds;
}

/**
 * Extracts both teams' abbreviated names (such as `"KRX"`) from the first
 * map that carries them.
 *
 * The round-strip header column (two `.team` cells) is the primary
 * source; the first scoreboard player tag of each overview table is the
 * fallback for maps without round data.
 *
 * @param gameEls - The per-map `div.vm-stats-game` elements.
 *
 * @returns The team tags, or an empty object when no map has them yet.
 */
export function parseTeamTags(gameEls: Array<Element>): {
	team1Tag?: string;
	team2Tag?: string;
} {
	for (const gameEl of gameEls) {
		const roundsEl = querySelector(gameEl, 'div.vlr-rounds');
		if (roundsEl) {
			for (const col of querySelectorAll(roundsEl, 'div.vlr-rounds-row-col')) {
				const teams = querySelectorAll(col, 'div.team');
				if (teams.length !== 2) continue;

				const team1Tag = normalizeText(getText(teams[0]));
				const team2Tag = normalizeText(getText(teams[1]));
				if (team1Tag && team2Tag) return { team1Tag, team2Tag };
			}
		}

		const [table1, table2] = querySelectorAll(gameEl, 'div.ovw-table');
		if (table1 && table2) {
			const team1Tag = normalizeText(
				getText(querySelector(table1, 'div.ovw-player-tag')),
			);
			const team2Tag = normalizeText(
				getText(querySelector(table2, 'div.ovw-player-tag')),
			);
			if (team1Tag && team2Tag) return { team1Tag, team2Tag };
		}
	}

	return {};
}

/**
 * Parses a single map's data from a `div.vm-stats-game` element.
 *
 * Extracts map name, duration, team scores (including half-side and
 * overtime breakdowns), round-by-round results, and per-player stats
 * from the overview tables.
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

	// Player stats: two overview tables per map (one per team)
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
		rounds: parseMapRounds(gameEl),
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
		// Fallback: get text from the stat square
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
