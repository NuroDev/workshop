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

import { getMapSlots, getMapStatus } from '#utils/match-tracker-helpers';

interface DiscordMessage {
	components: Array<APIContainerComponent | APITextDisplayComponent>;
}

interface SendDiscordMessageOptions {
	pingHere?: boolean;
	threadId?: string;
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

/** Builds the channel's persistent summary, retaining event and series metadata. */
export function buildMatchSummaryMessage(match: Match): DiscordMessage {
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
	return buildMessage(
		match,
		[
			`## Match Summary\n${seriesScore(match)}`,
			summary.join(' | '),
			veto,
			mapSummary(match),
		],
		matchStatus(match),
	);
}

const MAP_STATUS_LABELS = {
	complete: 'Complete',
	interrupted: 'Interrupted',
	live: 'LIVE',
	'not-played': 'Not Played',
	waiting: 'Waiting',
};

function matchStatus(match: Match): string {
	if (match.status === 'forfeited') return 'Match Forfeited';
	if (match.status === 'cancelled') return 'Match Cancelled';
	if (match.status === 'completed') return 'Match Complete';
	return match.status === 'live' ? 'Match Live' : 'Match Upcoming';
}

function mapSummary(match: Match): string {
	return getMapSlots(match)
		.map((map) => {
			const status = getMapStatus(match, map.mapNumber);
			const score =
				status === 'waiting' || status === 'not-played'
					? ''
					: `${formatMapScore(map.team1Score, map.team2Score)} | `;
			return `Map ${map.mapNumber}: ${escapeText(map.mapName ?? 'TBD')} | ${score}${MAP_STATUS_LABELS[status]}`;
		})
		.join('\n');
}

/**
 * Builds a persistent map message with its score, status, and the player with
 * the highest known ACS, including their K/D/A when a top performer is available.
 *
 * @param match - Latest parsed match state.
 * @param mapNumber - 1-based number of the map slot.
 * @returns The map layout, including a placeholder for unknown maps.
 */
export function buildMapMessage(match: Match, mapNumber: number): DiscordMessage {
	const map = getMapSlots(match).find((candidate) => candidate.mapNumber === mapNumber);
	const status = getMapStatus(match, mapNumber);
	const label = MAP_STATUS_LABELS[status];
	const title = `## Map ${mapNumber}: ${escapeText(map?.mapName ?? 'TBD')}`;
	if (!map || status === 'waiting' || status === 'not-played') {
		const conditional =
			status === 'waiting' &&
			match.bestOf &&
			mapNumber > Math.ceil(match.bestOf / 2)
				? ' (if needed)'
				: '';
		return buildMessage(
			match,
			[title, `**${label}**${conditional}`],
			`Map ${mapNumber} ${label}`,
		);
	}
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
			`${title}\n${formatMapScore(map.team1Score, map.team2Score)} | **${label}**`,
			status === 'complete' && topPerformer
				? `**Top Performer**\n${escapeText(topPerformer.playerName)} | ${topPerformer.kills ?? 0}/${topPerformer.deaths ?? 0}/${topPerformer.assists ?? 0} K/D/A (${topPerformer.acs} ACS)`
				: '',
		],
		`Map ${mapNumber} ${label}`,
	);
}

/**
 * Builds the final series and per-map score layout, labeling forfeits separately.
 *
 * @param match - Parsed match that has completed or been forfeited.
 * @returns The match-completion layout.
 */
export function buildMatchCompleteMessage(match: Match): DiscordMessage {
	const status = matchStatus(match);
	return buildMessage(
		match,
		[`## ${seriesScore(match)}\n**${status}**`, mapSummary(match)],
		status,
	);
}

function discordWebhookUrl(webhookUrl: string, messageId?: string): URL {
	try {
		const url = new URL(webhookUrl);
		if (messageId)
			url.pathname = `${url.pathname.replace(/\/$/, '')}/messages/${messageId}`;
		return url;
	} catch {
		throw new Error('Invalid Discord webhook URL');
	}
}

async function discordRequest(
	url: URL | string,
	init: RequestInit,
	operation: string,
): Promise<Response> {
	const result = await safeFetch(url, init);
	if (result.isOk()) return result.value;
	const error = await matchError(result.error, {
		HttpError: async (failure) => {
			if (failure.status === 429) {
				const header = failure.response.headers.get('Retry-After');
				let retryAfter = header === null ? NaN : Number(header);
				try {
					const body = (await failure.response.json()) as {
						retry_after?: unknown;
					} | null;
					if (typeof body?.retry_after === 'number')
						retryAfter = body.retry_after;
				} catch {
					// Discord can return a non-JSON response; retain the header delay.
				}
				// Workflow owns retries; avoid consuming its step timeout on long limits.
				if (Number.isFinite(retryAfter) && retryAfter > 0)
					await new Promise((resolve) =>
						setTimeout(resolve, Math.min(retryAfter * 1000, 60_000)),
					);
			}
			return `Discord ${operation} failed: HTTP ${failure.status}`;
		},
		// NetworkError contains the secret webhook URL, so never propagate it or its cause.
		NetworkError: () => `Discord ${operation} request failed`,
	});
	throw new Error(error);
}

function isDiscordId(value: unknown): value is string {
	return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value);
}

/**
 * Posts a Components V2 webhook message with `wait=true` and `with_components=true`
 * while preserving existing query parameters. Mentions are disabled unless
 * `pingHere` adds an explicit `@here` Text Display and permits everyone mentions.
 *
 * @param webhookUrl - Discord webhook URL to post to.
 * @param message - Component layout to send.
 * @param options - Optional ping and thread target, overriding the URL's thread ID.
 * @returns The created message ID for {@link editDiscordMessage}.
 * @throws On request failure or an invalid response ID.
 */
export async function sendDiscordMessage(
	webhookUrl: string,
	message: DiscordMessage,
	options: SendDiscordMessageOptions = {},
): Promise<string> {
	const payload = {
		allowed_mentions: { parse: options.pingHere ? ['everyone'] : [] },
		components: options.pingHere
			? [
					{ content: '@here', type: ComponentType.TextDisplay },
					...message.components,
				]
			: message.components,
		flags: MessageFlags.IsComponentsV2,
	};
	const url = discordWebhookUrl(webhookUrl);
	url.searchParams.set('wait', 'true');
	url.searchParams.set('with_components', 'true');
	if (options.threadId !== undefined)
		url.searchParams.set('thread_id', options.threadId);
	const response = await discordRequest(
		url,
		{
			body: JSON.stringify(payload),
			headers: { 'Content-Type': 'application/json' },
			method: 'POST',
		},
		'webhook send',
	);
	try {
		const body = (await response.json()) as { id?: unknown } | null;
		if (isDiscordId(body?.id)) return body.id;
	} catch {
		// Do not expose response bodies or parsing errors that could contain secrets.
	}
	throw new Error('Discord webhook send returned an invalid message ID');
}

/* oxlint-disable max-params -- Positional thread arguments are part of the transport contract. */
/**
 * Replaces a webhook message's components without allowing mentions. Sets the V2
 * flag and clears legacy content/embeds so existing start messages can convert;
 * that conversion cannot be undone. Request failures propagate to Workflow retries.
 *
 * @param webhookUrl - Discord webhook URL that created the message.
 * @param messageId - ID returned by {@link sendDiscordMessage}.
 * @param message - Replacement component layout.
 * @param threadId - Optional thread target, overriding the URL's thread ID.
 * @returns A promise that resolves after the edit request is handled.
 */
export async function editDiscordMessage(
	webhookUrl: string,
	messageId: string,
	message: DiscordMessage,
	threadId?: string,
): Promise<void> {
	const url = discordWebhookUrl(webhookUrl, messageId);
	url.searchParams.set('with_components', 'true');
	if (threadId !== undefined) url.searchParams.set('thread_id', threadId);
	await discordRequest(
		url,
		{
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
		},
		'webhook edit',
	);
}

/**
 * Discovers the webhook message's channel and starts a public/announcement thread
 * with bot authentication. An existing thread is reused after a lost response.
 * Discord gives message-based threads the same ID as their source message.
 *
 * @param webhookUrl - Webhook URL that created the source message.
 * @param botToken - Bot token with permission to create threads in the channel.
 * @param messageId - Source message ID.
 * @param name - Thread name, collapsed and limited to 1-100 characters.
 * @returns The existing or newly created thread ID.
 * @throws On request failure or invalid channel/thread response IDs.
 */
export async function createDiscordThread(
	webhookUrl: string,
	botToken: string,
	messageId: string,
	name: string,
): Promise<string> {
	if (!isDiscordId(messageId)) throw new Error('Invalid Discord source message ID');
	const response = await discordRequest(
		discordWebhookUrl(webhookUrl, messageId),
		{ method: 'GET' },
		'webhook message lookup',
	);
	let source: { channel_id?: unknown; thread?: { id?: unknown } | null } | null;
	try {
		source = await response.json();
	} catch {
		throw new Error('Discord webhook message lookup returned invalid JSON');
	}
	if (source?.thread !== undefined && source.thread !== null) {
		if (isDiscordId(source.thread.id) && source.thread.id === messageId)
			return source.thread.id;
		throw new Error('Discord webhook message lookup returned an invalid thread ID');
	}
	if (!isDiscordId(source?.channel_id))
		throw new Error('Discord webhook message lookup returned an invalid channel ID');
	const thread = await discordRequest(
		`https://discord.com/api/v10/channels/${source.channel_id}/messages/${messageId}/threads`,
		{
			body: JSON.stringify({
				auto_archive_duration: 1440,
				name:
					name.replace(/\s+/g, ' ').trim().slice(0, 100).trim() ||
					'Match discussion',
			}),
			headers: {
				Authorization: `Bot ${botToken}`,
				'Content-Type': 'application/json',
			},
			method: 'POST',
		},
		'thread creation',
	);
	try {
		const body = (await thread.json()) as { id?: unknown } | null;
		if (isDiscordId(body?.id) && body.id === messageId) return body.id;
	} catch {
		// A lost or malformed response is retryable via the source message lookup.
	}
	throw new Error('Discord thread creation returned an invalid thread ID');
}
/* oxlint-enable max-params */
