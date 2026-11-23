import { safeFetch } from '@result/fetch';
import type { MatchVetoAction, ParsedMatch as Match } from '@vlr-gg/parser/types';
import { matchError } from 'better-result';
import {
	type APIButtonComponentWithURL,
	type APIContainerComponent,
	type APITextDisplayComponent,
	ButtonStyle,
	ComponentType,
	MessageFlags,
	SeparatorSpacingSize,
} from 'discord-api-types/v10';

import type { ActiveRoundInfo } from '#/utils/match-tracker-helpers.ts';

interface DiscordMessage {
	components: Array<APIContainerComponent | APITextDisplayComponent>;
}

/**
 * A webhook message and the channel it landed in. For a forum webhook that is
 * the thread the message created or was posted into.
 */
export interface DiscordPost {
	channelId: string;
	messageId: string;
}

interface EditTarget {
	messageId: string;
	threadId?: string | null;
}

interface SendDiscordMessageOptions {
	pingHere?: boolean;
	/** Existing thread to post into; takes precedence over `threadName`. */
	threadId?: string | null;
	/** Name of a new forum thread to create from this message. */
	threadName?: string;
}

/**
 * Collapses upstream whitespace and truncates to 120 characters before escaping
 * Markdown and neutralizing mentions so text cannot introduce extra start pings.
 */
function escapeText(value: string): string {
	return value
		.replace(/\s+/g, ' ')
		.slice(0, 120)
		.replace(/[\\`*_{}[\]()<>#+\-.!|~]/g, '\\$&')
		.replace(/@/g, '@\u200b');
}

/**
 * Resolves a URL, optionally against a base, for a link button or thumbnail.
 * Returns null for missing, invalid, non-HTTP(S), or over-512-character URLs.
 */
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

/** Formats a map veto line, escaping the map and team label from the parser. */
function formatVetoAction(veto: MatchVetoAction): string {
	if (veto.action === 'remains') return `${escapeText(veto.map)} remains`;
	return `${escapeText(veto.teamShort)} ${veto.action} ${escapeText(veto.map)}`;
}

/** Returns the escaped team tag, falling back to its full name when absent. */
function teamLabel(team: Match['team1']): string {
	return escapeText(team.tag ?? team.name);
}

/** Formats the series score with compact team labels and zero for missing scores. */
function seriesScore(match: Match): string {
	return `${teamLabel(match.team1)} ${match.team1.score ?? 0} : ${match.team2.score ?? 0} ${teamLabel(match.team2)}`;
}

/** Formats map round totals as `13-2`, using `?` for either unknown total. */
function formatMapScore(t1: { total?: number }, t2: { total?: number }): string {
	return `${t1.total ?? '?'}-${t2.total ?? '?'}`;
}

/**
 * Builds the shared Components V2 container with an optional event thumbnail,
 * separated text groups, match/Twitch links, and a timestamped status footer.
 * Truncates nonempty groups to leave room within Discord's 4,000-character limit.
 *
 * @param match - Parsed match supplying the header, logo, and link destinations.
 * @param groups - Already-formatted Markdown groups; empty groups are omitted.
 * @param status - Application-generated status text for the footer.
 * @returns The component layout, without webhook flags or mention options.
 */
function buildMessage(
	match: Match,
	groups: Array<string>,
	status: string,
): DiscordMessage {
	const header: APITextDisplayComponent = {
		content: `${escapeText(match.eventName ?? 'VLR.gg')}\n## ${escapeText(match.team1.name)} vs ${escapeText(match.team2.name)}`,
		type: ComponentType.TextDisplay,
	};
	const logo = httpUrl(match.eventLogo);
	const components: APIContainerComponent['components'] = [
		logo
			? {
					accessory: { media: { url: logo }, type: ComponentType.Thumbnail },
					components: [header],
					type: ComponentType.Section,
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
			{
				divider: true,
				spacing: SeparatorSpacingSize.Small,
				type: ComponentType.Separator,
			},
			{
				content:
					group.length > groupLimit
						? `${group.slice(0, groupLimit - 3)}...`
						: group,
				type: ComponentType.TextDisplay,
			},
		);
	}

	const buttons: Array<APIButtonComponentWithURL> = [
		{
			label: 'View Match',
			style: ButtonStyle.Link,
			type: ComponentType.Button,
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
			style: ButtonStyle.Link,
			type: ComponentType.Button,
			url: new URL(stream.url).href,
		});
	components.push(
		{
			divider: true,
			spacing: SeparatorSpacingSize.Small,
			type: ComponentType.Separator,
		},
		{ components: buttons, type: ComponentType.ActionRow },
		{ content: footer, type: ComponentType.TextDisplay },
	);
	return {
		components: [
			{ accent_color: 0xfe5360, components, type: ComponentType.Container },
		],
	};
}

/**
 * Builds a forum thread name from the teams, event, and stage, cut to Discord's
 * 100-character limit. Thread names are plain text and never ping, so values are
 * only whitespace-collapsed, not Markdown-escaped.
 *
 * @param match - Parsed match supplying the team, event, and stage names.
 * @returns A name such as `Team A vs Team B | Masters | Playoffs: Grand Final`.
 */
export function buildThreadName(match: Match): string {
	const name = [
		`${match.team1.name} vs ${match.team2.name}`,
		match.eventName,
		match.eventSeries,
	]
		.filter(Boolean)
		.join(' | ')
		.replace(/\s+/g, ' ')
		.trim();
	const characters = Array.from(name);
	return characters.length > 100 ? `${characters.slice(0, 99).join('')}…` : name;
}

/**
 * Builds a start announcement with schedule, patch, vetoes, and map lineup.
 * Omits unknown-map rows when vetoes already describe the lineup.
 *
 * @param match - Parsed match that has just started.
 * @returns The start layout; sending and the optional `@here` ping are separate.
 */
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

/**
 * Builds the live scoreboard layout used to replace the start message in place.
 * Includes played-map scores and marks the active map as live.
 *
 * @param match - Latest parsed match state.
 * @param round - Active map and round used for the live marker and status footer.
 * @returns The current series and played-map score layout.
 */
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

/**
 * Builds a finished-map summary with its score, series score, and the player with
 * the highest known ACS, including their K/D/A when a top performer is available.
 *
 * @param match - Latest parsed match state.
 * @param mapNumber - 1-based number of the finished map.
 * @returns The map-completion layout, or null if the map is missing from the parse.
 */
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

/**
 * Builds the final series and per-map score layout, labeling forfeits separately.
 *
 * @param match - Parsed match that has completed or been forfeited.
 * @returns The match-completion layout.
 */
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

/**
 * Posts a Components V2 webhook message with `wait=true` and `with_components=true`
 * while preserving existing query parameters. Mentions are disabled unless
 * `pingHere` adds an explicit `@here` Text Display and permits everyone mentions.
 * `threadId` posts into that thread; otherwise `threadName` creates a forum thread.
 *
 * @param webhookUrl - Discord webhook URL to post to.
 * @param message - Component layout to send.
 * @param options - Optional `pingHere` setting, disabled by default, and thread target.
 * @returns The created message and channel IDs for {@link editDiscordMessage}, or
 * null on a request failure, invalid JSON response, or missing/non-string ID.
 */
export async function sendDiscordMessage(
	webhookUrl: string,
	message: DiscordMessage,
	options: SendDiscordMessageOptions = {},
): Promise<DiscordPost | null> {
	const payload = {
		allowed_mentions: { parse: options.pingHere ? ['everyone'] : [] },
		components: options.pingHere
			? [
					{ content: '@here', type: ComponentType.TextDisplay },
					...message.components,
				]
			: message.components,
		flags: MessageFlags.IsComponentsV2,
		...(!options.threadId && options.threadName
			? { thread_name: options.threadName }
			: {}),
	};
	const url = new URL(webhookUrl);
	if (options.threadId) url.searchParams.set('thread_id', options.threadId);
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
		const response = (await result.value.json()) as {
			channel_id?: unknown;
			id?: unknown;
		};
		if (typeof response.id !== 'string' || typeof response.channel_id !== 'string') {
			return null;
		}

		return {
			channelId: response.channel_id,
			messageId: response.id,
		};
	} catch {
		return null;
	}
}

/**
 * Replaces a webhook message's components without allowing mentions. Sets the V2
 * flag and clears legacy content/embeds so existing start messages can convert;
 * that conversion cannot be undone. Logs request failures without throwing them.
 *
 * @param webhookUrl - Discord webhook URL that created the message.
 * @param target - Message ID returned by {@link sendDiscordMessage}, and the thread
 * holding it, which Discord requires to edit a thread message.
 * @param message - Replacement component layout.
 * @returns A promise that resolves after the edit request is handled.
 */
export async function editDiscordMessage(
	webhookUrl: string,
	{ messageId, threadId }: EditTarget,
	message: DiscordMessage,
): Promise<void> {
	const url = new URL(webhookUrl);
	url.pathname = `${url.pathname}/messages/${messageId}`;
	if (threadId) url.searchParams.set('thread_id', threadId);
	url.searchParams.set('with_components', 'true');
	const result = await safeFetch(url, {
		body: JSON.stringify({
			allowed_mentions: { parse: [] },
			components: message.components,
			// Running trackers can still hold IDs belonging to legacy embed messages.
			content: null,
			embeds: null,
			flags: MessageFlags.IsComponentsV2,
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
