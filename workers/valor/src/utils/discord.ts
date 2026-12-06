import { safeFetch } from '@result/fetch';
import type {
	MatchStatus,
	MatchVetoAction,
	ParsedMatch as Match,
} from '@vlr-gg/parser/types';
import type { EventTier } from '@vlr-gg/vlr-client/constants';
import { matchError } from 'better-result';
import { env } from 'cloudflare:workers';
import { NonRetryableError } from 'cloudflare:workflows';
import {
	ButtonStyle,
	ComponentType,
	MessageFlags,
	SeparatorSpacingSize,
} from 'discord-api-types/v10';
import type {
	APIButtonComponentWithURL,
	APIContainerComponent,
	APIGuildForumChannel,
	APIMessage,
	APITextDisplayComponent,
	APIThreadChannel,
} from 'discord-api-types/v10';

import type { ActiveRoundInfo } from '#/utils/match-tracker-helpers.ts';

interface DiscordMessage {
	components: Array<APIContainerComponent | APITextDisplayComponent>;
}

/**
 * A posted message and the forum thread it created or was posted into.
 */
export interface DiscordPost {
	channelId: string;
	messageId: string;
}

interface EditTarget {
	messageId: string;
	threadId: string;
}

export interface SendDiscordMessageOptions {
	/**
	 * Stable for every attempt at the same post. A post into a thread sends it as
	 * a nonce, so a retry of a post that landed returns the first message.
	 */
	idempotencyKey: string;
	pingHere?: boolean;
	/** Forum tag names applied when this message creates the thread. */
	tagNames?: Array<string>;
	/** Thread to post into; when null, the message creates a forum thread. */
	threadId: string | null;
	/** Name of the forum thread this message creates. */
	threadName: string;
}

interface ThreadUpdate {
	archived: boolean;
	tagNames: Array<string>;
}

interface DiscordRequest {
	body?: unknown;
	method: 'GET' | 'PATCH' | 'POST';
}

const DISCORD_API = 'https://discord.com/api/v10';

// Discord caps a message nonce at 25 characters.
const NONCE_LENGTH = 25;

// A same-named forum thread this recent is taken to be an earlier attempt at
// the same post whose response was lost. Step retries finish well inside it.
const THREAD_REUSE_WINDOW_MS = 10 * 60 * 1000;

const DISCORD_EPOCH_MS = 1_420_070_400_000n;

/**
 * Forum tag names for each VLR.gg event tier; `all` is a filter, not a tier.
 */
const TIER_TAGS: Record<EventTier, string | null> = {
	all: null,
	collegiate: 'Collegiate',
	game_changers: 'Game Changers',
	offseason: 'Offseason',
	t3: 'Tier 3',
	vcl: 'Challengers',
	vct: 'VCT',
};

/**
 * Event-type tags matched against the event name, in priority order. VLR.gg names
 * league stages "Champions Tour 2026: …", so only a bare "Champions" is the event.
 */
const EVENT_TYPE_TAGS: Array<[tag: string, pattern: RegExp]> = [
	['Kickoff', /\bkickoff\b/i],
	['Masters', /\bmasters\b/i],
	['Champions', /\bchampions\b(?! tour)/i],
	['Stage', /\bstage\b/i],
];

const REGION_TAGS = ['Americas', 'EMEA', 'Pacific', 'China'];

const STATUS_TAGS: Partial<Record<MatchStatus, string>> = {
	completed: 'Completed',
	forfeited: 'Forfeited',
};

/**
 * Collapses upstream whitespace and truncates to 120 characters before escaping
 * Markdown and neutralizing mentions so text cannot introduce extra start pings.
 */
function escapeText(value: string): string {
	return value
		.replaceAll(/\s+/g, ' ')
		.slice(0, 120)
		.replaceAll(/[\\`*_{}[\]()<>#+\-.!|~]/g, String.raw`\$&`)
		.replaceAll('@', '@\u200b');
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
		.replaceAll(/\s+/g, ' ')
		.trim();
	const characters = Array.from(name);
	return characters.length > 100 ? `${characters.slice(0, 99).join('')}…` : name;
}

/**
 * Builds the forum tag names for a match thread: region and event type from the
 * event name (international events are tagged International), the tier the match
 * was discovered under, and its status (Live, Completed, or Forfeited).
 *
 * @param match - Parsed match supplying the event name and status.
 * @param tier - Discovery tier, or null when unknown.
 * @returns Tag names in display order; tags missing from the forum are skipped later.
 */
export function buildThreadTags(
	match: Match,
	tier: EventTier | null,
	includeStatus = true,
): Array<string> {
	const event = match.eventName ?? '';
	const eventType = EVENT_TYPE_TAGS.find(([, pattern]) => pattern.test(event))?.[0];
	const region =
		REGION_TAGS.find((name) => new RegExp(`\\b${name}\\b`, 'i').test(event)) ??
		(eventType === 'Masters' || eventType === 'Champions' ? 'International' : null);
	return [
		region,
		eventType,
		tier ? TIER_TAGS[tier] : null,
		includeStatus ? (STATUS_TAGS[match.status] ?? 'Live') : null,
	].filter((tag) => typeof tag === 'string');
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
 * Sends an authenticated bot request to the Discord API and parses its JSON body.
 * Throws on failure, so the calling step retries it.
 */
async function discordRequest<T>(
	label: string,
	path: string,
	{ body, method }: DiscordRequest,
): Promise<T> {
	const result = await safeFetch(`${DISCORD_API}${path}`, {
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
		headers: {
			Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
			'Content-Type': 'application/json',
		},
		method,
	});
	if (result.isErr()) {
		throw matchError(result.error, {
			HttpError: (e) => {
				const message = `Discord ${label} failed: ${e.status} ${e.statusText}`;
				// Other 4xx answers are permanent, such as a deleted message or a
				// missing permission, so retrying them only stalls the poll loop.
				return e.status >= 400 && e.status < 500 && e.status !== 429
					? new NonRetryableError(message)
					: new Error(message);
			},
			NetworkError: (e) =>
				new Error(`Discord ${label} request failed: ${e.message}`),
		});
	}
	return result.value.json<T>();
}

async function readForum(): Promise<APIGuildForumChannel | null> {
	return discordRequest<APIGuildForumChannel>(
		'forum lookup',
		`/channels/${env.DISCORD_CHANNEL_ID}`,
		{ method: 'GET' },
	).catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		return null;
	});
}

/**
 * Resolves tag names to the configured forum's tag IDs, case-insensitively,
 * skipping unknown names and keeping Discord's limit of 5 tags per thread.
 * Returns null when the forum can't be read, so callers leave tags untouched.
 */
function resolveTagIds(
	forum: APIGuildForumChannel | null,
	names: Array<string>,
): Array<string> | null {
	if (!forum) return null;
	const ids = new Map(
		(forum.available_tags ?? []).map((tag) => [tag.name.toLowerCase(), tag.id]),
	);
	return names.flatMap((name) => ids.get(name.toLowerCase()) ?? []).slice(0, 5);
}

async function toNonce(key: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
	return Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(16).padStart(2, '0'),
	)
		.join('')
		.slice(0, NONCE_LENGTH);
}

function snowflakeTime(id: string): number {
	return Number((BigInt(id) >> 22n) + DISCORD_EPOCH_MS);
}

/**
 * Finds an active thread in the forum named `name` and created within
 * `THREAD_REUSE_WINDOW_MS`. Returns null when there is none or the threads
 * can't be read, so the caller creates the thread.
 */
async function findRecentThread(
	forum: APIGuildForumChannel | null,
	name: string,
): Promise<APIThreadChannel | null> {
	if (!forum?.guild_id) return null;
	const active = await discordRequest<{ threads: Array<APIThreadChannel> }>(
		'active thread lookup',
		`/guilds/${forum.guild_id}/threads/active`,
		{ method: 'GET' },
	).catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		return null;
	});
	return (
		active?.threads.find(
			(thread) =>
				thread.parent_id === forum.id &&
				thread.name === name &&
				Date.now() - snowflakeTime(thread.id) < THREAD_REUSE_WINDOW_MS,
		) ?? null
	);
}

/**
 * Posts a Components V2 message as the bot. With `threadId` it posts into that
 * thread; otherwise it creates a thread in the `DISCORD_CHANNEL_ID` forum named
 * `threadName`, tagged with whichever `tagNames` the forum has, with this message
 * as its starter. Mentions are disabled unless `pingHere` adds an explicit `@here`
 * Text Display and permits everyone mentions.
 *
 * Both paths are safe to retry after a write that landed but lost its response.
 * A post into a thread sends a nonce that Discord enforces. Thread creation has
 * no nonce, so it first reuses a same-named thread from the last few minutes.
 *
 * @param message - Component layout to send.
 * @param options - Thread target, new-thread name and tags, `pingHere`, and the idempotency key.
 * @returns The message and thread IDs for {@link editDiscordMessage}.
 * @throws When a request fails. A 4xx other than 429 throws `NonRetryableError`.
 */
export async function sendDiscordMessage(
	message: DiscordMessage,
	{
		idempotencyKey,
		pingHere = false,
		tagNames = [],
		threadId,
		threadName,
	}: SendDiscordMessageOptions,
): Promise<DiscordPost> {
	const payload = {
		allowed_mentions: { parse: pingHere ? ['everyone'] : [] },
		components: pingHere
			? [
					{ content: '@here', type: ComponentType.TextDisplay },
					...message.components,
				]
			: message.components,
		flags: MessageFlags.IsComponentsV2,
	};
	if (threadId) {
		const posted = await discordRequest<APIMessage>(
			'message',
			`/channels/${threadId}/messages`,
			{
				body: {
					...payload,
					enforce_nonce: true,
					nonce: await toNonce(idempotencyKey),
				},
				method: 'POST',
			},
		);
		return { channelId: posted.channel_id, messageId: posted.id };
	}

	const forum = await readForum();
	const existing = await findRecentThread(forum, threadName);
	if (existing) {
		console.warn(
			`Reusing thread ${existing.id} from an earlier attempt at this post`,
		);
		// A forum thread's id is also its starter message's id.
		return { channelId: existing.id, messageId: existing.id };
	}
	const appliedTags = resolveTagIds(forum, tagNames);
	const thread = await discordRequest<APIThreadChannel & { message?: APIMessage }>(
		'thread creation',
		`/channels/${env.DISCORD_CHANNEL_ID}/threads`,
		{
			body: {
				...(appliedTags ? { applied_tags: appliedTags } : {}),
				message: payload,
				name: threadName,
			},
			method: 'POST',
		},
	);
	return { channelId: thread.id, messageId: thread.message?.id ?? thread.id };
}

/**
 * Replaces a bot message's components without allowing mentions.
 *
 * @param target - Message ID returned by {@link sendDiscordMessage} and its thread.
 * @param message - Replacement component layout.
 * @returns A promise that resolves once Discord accepts the edit.
 * @throws When the edit request fails. A 4xx other than 429 throws `NonRetryableError`.
 */
export async function editDiscordMessage(
	{ messageId, threadId }: EditTarget,
	message: DiscordMessage,
): Promise<void> {
	await discordRequest<APIMessage>(
		'edit',
		`/channels/${threadId}/messages/${messageId}`,
		{
			body: {
				allowed_mentions: { parse: [] },
				components: message.components,
				flags: MessageFlags.IsComponentsV2,
			},
			method: 'PATCH',
		},
	);
}

/**
 * Replaces a match thread's tags with whichever `tagNames` the forum has and sets
 * its archived state. Archived threads stay unlocked, so a reply reopens them.
 * Tags are left as they are when the forum can't be read.
 *
 * @param threadId - Thread to update.
 * @param update - Archived state and tag names to apply.
 * @returns A promise that resolves once Discord accepts the update.
 * @throws When the update request fails. A 4xx other than 429 throws `NonRetryableError`.
 */
export async function updateDiscordThread(
	threadId: string,
	{ archived, tagNames }: ThreadUpdate,
): Promise<void> {
	const appliedTags = resolveTagIds(await readForum(), tagNames);
	await discordRequest<APIThreadChannel>('thread update', `/channels/${threadId}`, {
		body: { ...(appliedTags ? { applied_tags: appliedTags } : {}), archived },
		method: 'PATCH',
	});
}
