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

const DISCORD_API = 'https://discord.com/api/v10';

/**
 * Minutes of inactivity before Discord auto-archives a match thread
 */
const THREAD_AUTO_ARCHIVE_MINUTES = 1440;

interface DiscordMessage {
	components: Array<APIContainerComponent | APITextDisplayComponent>;
}

/**
 * A channel or thread the bot posts to, with the bot token used to authorize it
 */
export interface DiscordChannel {
	id: string;
	token: string;
}

interface SendDiscordMessageOptions {
	pingHere?: boolean;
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
 * @returns The component layout, without message flags or mention options.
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
 * Builds the schedule, patch, veto, and map lineup overview shared by the
 * starting-soon and start announcements. Omits unknown-map rows when vetoes
 * already describe the lineup.
 */
function buildMatchOverviewMessage(match: Match, status: string): DiscordMessage {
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
	return buildMessage(match, [summary.join(' | '), veto, maps], status);
}

/**
 * Builds the starting-soon announcement that opens a match thread.
 *
 * @param match - Parsed match that is about to start.
 * @returns The overview layout; sending and the optional `@here` ping are separate.
 */
export function buildMatchStartingSoonMessage(match: Match): DiscordMessage {
	return buildMatchOverviewMessage(match, 'Starting Soon');
}

/**
 * Builds a start announcement with schedule, patch, vetoes, and map lineup.
 *
 * @param match - Parsed match that has just started.
 * @returns The start layout; sending and the optional `@here` ping are separate.
 */
export function buildMatchStartMessage(match: Match): DiscordMessage {
	return buildMatchOverviewMessage(match, 'Match Started');
}

/**
 * Builds a plain-text thread name (`Team A vs Team B`) within Discord's
 * 100-character limit.
 *
 * @param match - Parsed match the thread follows.
 * @returns The thread name.
 */
export function buildThreadName(match: Match): string {
	return `${match.team1.name} vs ${match.team2.name}`
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 100);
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
 * Posts a Components V2 message as the bot. Mentions are disabled unless
 * `pingHere` adds an explicit `@here` Text Display and permits everyone mentions.
 *
 * @param channel - Channel or thread to post to, with the bot token.
 * @param message - Component layout to send.
 * @param options - Optional `pingHere` setting, disabled by default.
 * @returns The created message ID for {@link editDiscordMessage} and
 * {@link createDiscordThread}, or null on a request failure, invalid JSON
 * response, or missing/non-string ID.
 */
export async function sendDiscordMessage(
	channel: DiscordChannel,
	message: DiscordMessage,
	options: SendDiscordMessageOptions = {},
): Promise<string | null> {
	const result = await safeFetch(`${DISCORD_API}/channels/${channel.id}/messages`, {
		body: JSON.stringify({
			allowed_mentions: { parse: options.pingHere ? ['everyone'] : [] },
			components: options.pingHere
				? [
						{ content: '@here', type: ComponentType.TextDisplay },
						...message.components,
					]
				: message.components,
			flags: MessageFlags.IsComponentsV2,
		}),
		headers: botHeaders(channel),
		method: 'POST',
	});
	if (result.isErr()) {
		const error = matchError(result.error, {
			HttpError: (e) => `Discord message failed: ${e.status} ${e.statusText}`,
			NetworkError: (e) => `Discord message request failed: ${e.message}`,
		});
		console.error(error);
		return null;
	}
	return readId(result.value);
}

/**
 * Replaces a bot message's components without allowing mentions. Logs request
 * failures without throwing them.
 *
 * @param channel - Channel or thread holding the message, with the bot token.
 * @param messageId - ID returned by {@link sendDiscordMessage}.
 * @param message - Replacement component layout.
 * @returns A promise that resolves after the edit request is handled.
 */
export async function editDiscordMessage(
	channel: DiscordChannel,
	messageId: string,
	message: DiscordMessage,
): Promise<void> {
	const result = await safeFetch(
		`${DISCORD_API}/channels/${channel.id}/messages/${messageId}`,
		{
			body: JSON.stringify({
				allowed_mentions: { parse: [] },
				components: message.components,
				flags: MessageFlags.IsComponentsV2,
			}),
			headers: botHeaders(channel),
			method: 'PATCH',
		},
	);
	if (result.isErr()) {
		const error = matchError(result.error, {
			HttpError: (e) => `Discord message edit failed: ${e.status} ${e.statusText}`,
			NetworkError: (e) => `Discord message edit request failed: ${e.message}`,
		});
		console.error(error);
	}
}

/**
 * Starts a public thread on an existing channel message. Logs request failures
 * without throwing them.
 *
 * @param channel - Channel holding the message, with the bot token.
 * @param messageId - ID of the message to start the thread from.
 * @param name - Thread name, see {@link buildThreadName}.
 * @returns The thread's channel ID, or null on a request failure, invalid JSON
 * response, or missing/non-string ID.
 */
export async function createDiscordThread(
	channel: DiscordChannel,
	messageId: string,
	name: string,
): Promise<string | null> {
	const result = await safeFetch(
		`${DISCORD_API}/channels/${channel.id}/messages/${messageId}/threads`,
		{
			body: JSON.stringify({
				auto_archive_duration: THREAD_AUTO_ARCHIVE_MINUTES,
				name,
			}),
			headers: botHeaders(channel),
			method: 'POST',
		},
	);
	if (result.isErr()) {
		const error = matchError(result.error, {
			HttpError: (e) => `Discord thread create failed: ${e.status} ${e.statusText}`,
			NetworkError: (e) => `Discord thread create request failed: ${e.message}`,
		});
		console.error(error);
		return null;
	}
	return readId(result.value);
}

function botHeaders(channel: DiscordChannel): Record<string, string> {
	return {
		Authorization: `Bot ${channel.token}`,
		'Content-Type': 'application/json',
	};
}

/** Reads the string `id` of a created Discord resource, or null when absent or invalid. */
async function readId(response: Response): Promise<string | null> {
	try {
		const body = (await response.json()) as { id?: unknown };
		return typeof body.id === 'string' ? body.id : null;
	} catch {
		return null;
	}
}
