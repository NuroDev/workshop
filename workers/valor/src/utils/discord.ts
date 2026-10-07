import { safeFetch } from '@result/fetch';
import type { MatchVetoAction, ParsedMatch as Match } from '@vlr-gg/parser/types';
import { matchError } from 'better-result';

import type { ActiveRoundInfo } from '#utils/match-tracker-helpers';

interface TextDisplay {
	type: 10;
	content: string;
}

interface LinkButton {
	type: 2;
	style: 5;
	label: 'View Match' | 'Watch Stream';
	url: string;
}

interface ActionRow {
	type: 1;
	components: Array<LinkButton>;
}

interface Section {
	type: 9;
	components: [TextDisplay];
	accessory: {
		type: 11;
		media: { url: string };
	};
}

interface Separator {
	type: 14;
	divider: true;
	spacing: 1;
}

interface Container {
	type: 17;
	accent_color: number;
	components: Array<TextDisplay | Section | Separator | ActionRow>;
}

interface DiscordMessage {
	components: Array<Container | TextDisplay>;
}

interface SendDiscordMessageOptions {
	pingHere?: boolean;
}

function escapeText(value: string): string {
	// Upstream text must not introduce Markdown or extra start-message pings.
	return value
		.replace(/\s+/g, ' ')
		.slice(0, 120)
		.replace(/[\\`*_{}[\]()<>#+\-.!|~]/g, '\\$&')
		.replace(/@/g, '@\u200b');
}

function httpUrl(value: string | undefined, base?: string): string | null {
	if (!value) return null;
	try {
		const url = new URL(value, base);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
		return url.href.length <= 512 ? url.href : null;
	} catch {
		return null;
	}
}

function formatVetoAction(veto: MatchVetoAction): string {
	if (veto.action === 'remains') return `${escapeText(veto.map)} remains`;
	return `${escapeText(veto.teamShort)} ${veto.action} ${escapeText(veto.map)}`;
}

function teamLabel(team: Match['team1']): string {
	return escapeText(team.tag ?? team.name);
}

function seriesScore(match: Match): string {
	return `${teamLabel(match.team1)} ${match.team1.score ?? 0} : ${match.team2.score ?? 0} ${teamLabel(match.team2)}`;
}

function formatMapScore(t1: { total?: number }, t2: { total?: number }): string {
	return `${t1.total ?? '?'}-${t2.total ?? '?'}`;
}

function buildMessage(
	match: Match,
	groups: Array<string>,
	status: string,
): DiscordMessage {
	const header: TextDisplay = {
		content: `${escapeText(match.eventName ?? 'VLR.gg')}\n## ${escapeText(match.team1.name)} vs ${escapeText(match.team2.name)}`,
		type: 10,
	};
	const logo = httpUrl(match.eventLogo);
	const components: Container['components'] = [
		logo
			? {
					accessory: { media: { url: logo }, type: 11 },
					components: [header],
					type: 9,
				}
			: header,
	];
	const footer = `-# ${status} | Updated <t:${Math.floor(Date.now() / 1000)}:t>`;
	const nonemptyGroups = groups.filter(Boolean);
	// Reserve room for the header, status and optional @here within 4,000 characters.
	const groupLimit = Math.floor(
		(3900 - header.content.length - footer.length) /
			Math.max(nonemptyGroups.length, 1),
	);
	for (const group of nonemptyGroups) {
		components.push(
			{ divider: true, spacing: 1, type: 14 },
			{
				content:
					group.length > groupLimit
						? `${group.slice(0, groupLimit - 3)}...`
						: group,
				type: 10,
			},
		);
	}

	const buttons: Array<LinkButton> = [
		{
			label: 'View Match',
			style: 5,
			type: 2,
			url:
				httpUrl(match.url, 'https://www.vlr.gg') ??
				`https://www.vlr.gg/${match.id}`,
		},
	];
	const stream = match.streams.find((candidate) => {
		const url = httpUrl(candidate.url);
		if (!url) return false;
		const { hostname } = new URL(url);
		return hostname === 'twitch.tv' || hostname.endsWith('.twitch.tv');
	});
	if (stream)
		buttons.push({
			label: 'Watch Stream',
			style: 5,
			type: 2,
			url: new URL(stream.url).href,
		});
	components.push(
		{ divider: true, spacing: 1, type: 14 },
		{ components: buttons, type: 1 },
		{ content: footer, type: 10 },
	);
	return { components: [{ accent_color: 0xfe5360, components, type: 17 }] };
}

/** Announces a start with schedule, vetoes and the known map lineup. */
export function buildMatchStartMessage(match: Match): DiscordMessage {
	const summary = new Array<string>();
	if (match.bestOf) summary.push(`Best of ${match.bestOf}`);
	if (match.scheduledAt) {
		const unix = Math.floor(new Date(match.scheduledAt).getTime() / 1000);
		if (Number.isFinite(unix)) summary.push(`Scheduled <t:${unix}:F>`);
	}
	if (match.patch) summary.push(`Patch ${escapeText(match.patch)}`);
	const veto = match.vetoes.length
		? `**Map Veto**\n${match.vetoes.map(formatVetoAction).join('\n')}`
		: '';
	const hasKnownMap = match.maps.some(
		(map) => map.mapName && map.mapName.toLowerCase() !== 'tbd',
	);
	const maps =
		hasKnownMap || match.vetoes.length === 0
			? match.maps
					.map(
						(map) =>
							`Map ${map.mapNumber}: ${escapeText(map.mapName ?? 'TBD')}`,
					)
					.join('\n')
			: '';
	return buildMessage(match, [summary.join(' | '), veto, maps], 'Match Started');
}

/** Replaces the start layout with the current series and played-map scores. */
export function buildLiveScoreboardMessage(
	match: Match,
	round: ActiveRoundInfo,
): DiscordMessage {
	const maps = match.maps
		.filter((map) => (map.team1Score.total ?? 0) + (map.team2Score.total ?? 0) > 0)
		.map(
			(map) =>
				`${escapeText(map.mapName ?? `Map ${map.mapNumber}`)}: ${formatMapScore(map.team1Score, map.team2Score)}${map.mapNumber === round.mapNumber ? ' **LIVE**' : ''}`,
		)
		.join('\n');
	return buildMessage(
		match,
		[`## ${seriesScore(match)}`, maps],
		`Live | Map ${round.mapNumber}, Round ${round.roundNumber}`,
	);
}

/** Summarizes a finished map and its top performer, or returns null for a missing map. */
export function buildMapCompleteMessage(
	match: Match,
	mapNumber: number,
): DiscordMessage | null {
	const map = match.maps.find((candidate) => candidate.mapNumber === mapNumber);
	if (!map) return null;
	const topPerformer = map.playerStats.reduce<(typeof map.playerStats)[number] | null>(
		(best, player) => {
			if (player.acs === undefined) return best;
			if (best?.acs === undefined || player.acs > best.acs) return player;
			return best;
		},
		null,
	);
	return buildMessage(
		match,
		[
			`## ${escapeText(map.mapName ?? `Map ${mapNumber}`)}: ${formatMapScore(map.team1Score, map.team2Score)}\nSeries: ${seriesScore(match)}`,
			topPerformer
				? `**Top Performer**\n${escapeText(topPerformer.playerName)} | ${topPerformer.kills ?? 0}/${topPerformer.deaths ?? 0}/${topPerformer.assists ?? 0} K/D/A (${topPerformer.acs} ACS)`
				: '',
		],
		`Map ${mapNumber} Complete`,
	);
}

/** Announces the final series and map scores, including forfeits. */
export function buildMatchCompleteMessage(match: Match): DiscordMessage {
	const status = match.status === 'forfeited' ? 'Match Forfeited' : 'Match Complete';
	const maps = match.maps
		.map(
			(map) =>
				`${escapeText(map.mapName ?? `Map ${map.mapNumber}`)}: ${formatMapScore(map.team1Score, map.team2Score)}`,
		)
		.join('\n');
	return buildMessage(match, [`## ${seriesScore(match)}\n**${status}**`, maps], status);
}

/** Posts a component message and returns its ID for later live-scoreboard edits. */
export async function sendDiscordMessage(
	webhookUrl: string,
	message: DiscordMessage,
	options: SendDiscordMessageOptions = {},
): Promise<string | null> {
	const payload = {
		allowed_mentions: { parse: options.pingHere ? ['everyone'] : [] },
		components: options.pingHere
			? [{ content: '@here', type: 10 }, ...message.components]
			: message.components,
		flags: 32768,
	};
	const url = new URL(webhookUrl);
	url.searchParams.set('wait', 'true');
	url.searchParams.set('with_components', 'true');
	const result = await safeFetch(url, {
		body: JSON.stringify(payload),
		headers: { 'Content-Type': 'application/json' },
		method: 'POST',
	});
	if (result.isErr()) {
		const error = matchError(result.error, {
			HttpError: (e) => `Discord webhook failed: ${e.status} ${e.statusText}`,
			NetworkError: (e) => `Discord webhook request failed: ${e.message}`,
		});
		console.error(error);
		return null;
	}
	try {
		const response = (await result.value.json()) as { id?: unknown };
		return typeof response.id === 'string' ? response.id : null;
	} catch {
		return null;
	}
}

/** Edits either a V2 scoreboard or a legacy start message without pinging. */
export async function editDiscordMessage(
	webhookUrl: string,
	messageId: string,
	message: DiscordMessage,
): Promise<void> {
	const url = new URL(webhookUrl);
	url.pathname = `${url.pathname}/messages/${messageId}`;
	url.searchParams.set('with_components', 'true');
	const result = await safeFetch(url, {
		body: JSON.stringify({
			allowed_mentions: { parse: [] },
			components: message.components,
			// Running trackers can still hold IDs belonging to legacy embed messages.
			content: null,
			embeds: null,
			flags: 32768,
		}),
		headers: { 'Content-Type': 'application/json' },
		method: 'PATCH',
	});
	if (result.isErr()) {
		const error = matchError(result.error, {
			HttpError: (e) => `Discord webhook edit failed: ${e.status} ${e.statusText}`,
			NetworkError: (e) => `Discord webhook edit request failed: ${e.message}`,
		});
		console.error(error);
	}
}
