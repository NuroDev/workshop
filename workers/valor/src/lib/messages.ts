import type {
	MapVeto,
	Match,
	MatchMap,
	MatchTeam,
	PlayerStats,
} from '@nurodev/vlr-gg/parser';
import type { TrackingOutcome } from '@nurodev/vlr-gg/workflows';
import type {
	APIButtonComponentWithURL,
	APICollapsibleItem,
	APIComponentInContainer,
	APIContainerComponent,
	APISeparatorComponent,
	APITextDisplayComponent,
} from 'discord-api-types/v10';

import { ButtonStyle, ComponentType, SeparatorSpacingSize } from '#/lib/discord-enums.ts';

const VALORANT_RED = 0xfe5360;

const ZERO_WIDTH_SPACE = '\u200B';

const OUTCOME_STATUSES: Readonly<Record<TrackingOutcome, string>> = {
	cancelled: 'Match Cancelled',
	completed: 'Match Complete',
	forfeited: 'Match Forfeited',
	unresolved: 'No Result',
};

const DIVIDER: APISeparatorComponent = {
	divider: true,
	spacing: SeparatorSpacingSize.Small,
	type: ComponentType.Separator,
};

/**
 * Builds the message that announces the start of a match.
 */
export function buildStartMessage(match: Match): APIContainerComponent {
	const summary = [
		match.bestOf === null ? null : `Best of ${match.bestOf}`,
		match.scheduledAt === null
			? null
			: `Scheduled ${formatTime(Date.parse(match.scheduledAt), 'F')}`,
		match.patch === null ? null : `Patch ${toPlainText(match.patch)}`,
	].filter((part) => part !== null);
	const vetoes = match.vetoes.map(formatVeto);
	const maps = match.maps.map(
		(map) => `Map ${map.number}: ${toPlainText(map.name ?? 'TBD')}`,
	);
	const hasNamedMap = match.maps.some((map) => map.name !== null);

	return buildMessage(match, {
		groups: [
			summary.join(' | '),
			vetoes.length > 0 ? ['**Map Veto**', ...vetoes].join('\n') : '',
			hasNamedMap || vetoes.length === 0 ? maps.join('\n') : '',
		],
		status: 'Match Started',
	});
}

/**
 * Builds the scoreboard that replaces the start message while the match is live.
 */
export function buildScoreboardMessage(
	match: Match,
	active: MatchMap,
): APIContainerComponent {
	const maps = listPlayedMaps(match).map(
		(map) =>
			`${formatMapScore(map)}${map.number === active.number ? ' **LIVE**' : ''}`,
	);

	return buildMessage(match, {
		groups: [`## ${formatMatchScore(match)}`, maps.join('\n')],
		status: `Live | Map ${active.number}, Round ${countRounds(active)}`,
	});
}

/**
 * Builds the scoreboard that stays once the match is no longer followed.
 */
export function buildFinalScoreboardMessage(
	match: Match,
	outcome: TrackingOutcome,
): APIContainerComponent {
	return buildMessage(match, {
		groups: [
			`## ${formatMatchScore(match)}`,
			listPlayedMaps(match).map(formatMapScore).join('\n'),
		],
		status: OUTCOME_STATUSES[outcome],
	});
}

/**
 * Builds the message for a map that ended.
 */
export function buildMapMessage(match: Match, map: MatchMap): APIContainerComponent {
	const [best] = sortByAcs(map.players);

	return buildMessage(match, {
		groups: [
			`## ${formatMapScore(map)}\nSeries: ${formatMatchScore(match)}`,
			best && best.acs !== null
				? `**Top Performer**\n${toPlainText(best.name)} | ${best.kills ?? 0}/${best.deaths ?? 0}/${best.assists ?? 0} K/D/A (${best.acs} ACS)`
				: '',
		],
		stats: buildStatsItems(match, map, 'Player stats'),
		status: `Map ${map.number} Complete`,
	});
}

/**
 * Builds the message for the result of a match.
 */
export function buildResultMessage(match: Match): APIContainerComponent {
	const maps = listPlayedMaps(match);
	const status = match.status === 'forfeited' ? 'Match Forfeited' : 'Match Complete';

	return buildMessage(match, {
		groups: [
			`## ${formatMatchScore(match)}\n**${status}**`,
			maps.map(formatMapScore).join('\n'),
		],
		stats: maps.flatMap((map) => buildStatsItems(match, map, getMapName(map))),
		status,
	});
}

function buildMessage(
	match: Match,
	{
		groups,
		stats = [],
		status,
	}: { groups: Array<string>; stats?: Array<APICollapsibleItem>; status: string },
): APIContainerComponent {
	const buttons = [buildLink('View Match', match.url)];
	const stream = match.streams.find(({ url }) => isTwitchUrl(url));
	if (stream) buttons.push(buildLink('Watch Stream', stream.url));

	return {
		accent_color: VALORANT_RED,
		components: [
			buildHeader(match),
			...groups.flatMap((group) =>
				group === '' ? [] : [DIVIDER, buildText(group)],
			),
			...(stats.length === 0
				? []
				: [
						DIVIDER,
						{
							items: stats,
							type: ComponentType.Collapsible,
						},
					]),
			DIVIDER,
			{
				components: buttons,
				type: ComponentType.ActionRow,
			},
			buildText(`-# ${status} | Updated ${formatTime(Date.now(), 't')}`),
		],
		type: ComponentType.Container,
	};
}

function buildHeader({ event, team1, team2 }: Match): APIComponentInContainer {
	const text = buildText(
		`${toPlainText(event.name ?? 'VLR.gg')}\n## ${toPlainText(team1.name)} vs ${toPlainText(team2.name)}`,
	);
	if (event.logo === null) return text;

	return {
		accessory: {
			media: {
				url: event.logo,
			},
			type: ComponentType.Thumbnail,
		},
		components: [text],
		type: ComponentType.Section,
	};
}

function buildText(content: string): APITextDisplayComponent {
	return {
		content,
		type: ComponentType.TextDisplay,
	};
}

function buildLink(label: string, url: string): APIButtonComponentWithURL {
	return {
		label,
		style: ButtonStyle.Link,
		type: ComponentType.Button,
		url,
	};
}

function buildStatsItems(
	match: Match,
	{ players }: MatchMap,
	label: string,
): Array<APICollapsibleItem> {
	if (players.every(({ acs }) => acs === null)) return [];

	return [
		{
			components: [buildText(formatStats(match, players))],
			label,
		},
	];
}

function isTwitchUrl(url: string): boolean {
	return /^https:\/\/(?:\w+\.)?twitch\.tv\//u.test(url);
}

function listPlayedMaps(match: Match): Array<MatchMap> {
	return match.maps.filter((map) => countRounds(map) > 0);
}

function sortByAcs(players: Array<PlayerStats>): Array<PlayerStats> {
	return players.toSorted((a, b) => (b.acs ?? 0) - (a.acs ?? 0));
}

function countRounds(map: MatchMap): number {
	return (map.team1Score.total ?? 0) + (map.team2Score.total ?? 0);
}

function formatTime(milliseconds: number, style: 'F' | 't'): string {
	return `<t:${Math.floor(milliseconds / 1_000)}:${style}>`;
}

function formatVeto(veto: MapVeto): string {
	return veto.action === 'remains'
		? `${toPlainText(veto.map)} remains`
		: `${toPlainText(veto.team)} ${veto.action} ${toPlainText(veto.map)}`;
}

function getMapName(map: MatchMap): string {
	return map.name ?? `Map ${map.number}`;
}

function formatMapScore(map: MatchMap): string {
	return `${toPlainText(getMapName(map))}: ${map.team1Score.total ?? 0}-${map.team2Score.total ?? 0}`;
}

function formatMatchScore({ team1, team2 }: Match): string {
	return `${formatTeam(team1)} ${team1.score ?? 0} : ${team2.score ?? 0} ${formatTeam(team2)}`;
}

function formatTeam(team: MatchTeam): string {
	return toPlainText(team.tag ?? team.name);
}

function formatStats({ team1, team2 }: Match, players: Array<PlayerStats>): string {
	const teams = [
		listStatsRows(
			team1,
			players.filter(({ team }) => team === 'team1'),
		),
		listStatsRows(
			team2,
			players.filter(({ team }) => team === 'team2'),
		),
	].filter((rows) => rows.length > 0);
	const allRows = teams.flat();
	const tables = teams.map((rows) =>
		rows.map((row) => formatStatsRow(row, allRows)).join('\n'),
	);

	return `\`\`\`\n${tables.join('\n\n')}\n\`\`\``;
}

function listStatsRows(
	team: MatchTeam,
	players: Array<PlayerStats>,
): Array<Array<string>> {
	if (players.length === 0) return [];

	return [
		[toCodeText(team.tag ?? team.name), 'Agent', 'K/D/A', 'ACS', 'ADR'],
		...sortByAcs(players).map((player) => [
			toCodeText(player.name),
			toCodeText(player.agent ?? '-'),
			`${player.kills ?? '-'}/${player.deaths ?? '-'}/${player.assists ?? '-'}`,
			`${player.acs ?? '-'}`,
			`${player.adr ?? '-'}`,
		]),
	];
}

function formatStatsRow(row: Array<string>, allRows: Array<Array<string>>): string {
	return row
		.map((cell, column) => {
			const cells = allRows.flatMap((other) => other.slice(column, column + 1));
			const width = Math.max(...cells.map(({ length }) => length));
			const isNumber = column > 2;
			return isNumber ? cell.padStart(width) : cell.padEnd(width);
		})
		.join('  ');
}

function toCodeText(text: string): string {
	// Markdown escapes show literally in a code block, so a backtick can only be removed.
	return text.replaceAll('`', '');
}

function toPlainText(text: string): string {
	return text
		.replaceAll(/[\\`*_{}[\]()<>#+\-.!|~]/gu, String.raw`\$&`)
		.replaceAll('@', `@${ZERO_WIDTH_SPACE}`);
}
