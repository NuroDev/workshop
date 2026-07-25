import { safeFetch } from '@result/fetch';
import type { MatchStatus, ParsedMatch as Match } from '@vlr-gg/parser/types';
import { matchError } from 'better-result';

interface DiscordEmbedField {
	inline?: boolean;
	name: string;
	value: string;
}

interface DiscordEmbed {
	author?: {
		icon_url?: string;
		name: string;
		url?: string;
	};
	color?: number;
	description?: string;
	fields?: Array<DiscordEmbedField>;
	footer?: {
		icon_url?: string;
		text: string;
	};
	image?: {
		url: string;
	};
	thumbnail?: {
		url: string;
	};
	title?: string;
	timestamp?: string;
	url?: string;
}

const READABLE_EVENT_STATUS = {
	cancelled: 'Match Cancelled',
	completed: 'Match Complete',
	forfeited: 'Match Forfeited',
	live: 'Match Started',
	upcoming: 'Upcoming Match',
} satisfies Record<MatchStatus, string>;

/**
 * Check if a provided URL is a valid Twitch URL
 *
 * @param url - The URL to check against
 *
 * @returns Whether the URL is a valid Twitch.tv URL
 */
function isTwitchUrl(url: string): boolean {
	try {
		const { hostname } = new URL(url);
		return hostname === 'twitch.tv' || hostname.endsWith('.twitch.tv');
	} catch {
		return false;
	}
}

/**
 * Builds the Discord embed announcing a match that has just started.
 *
 * @param match - The parsed match to announce.
 *
 * @returns The Discord embed describing the started match.
 */
export function buildMatchStartEmbed(match: Match): DiscordEmbed {
	const fields = new Array<DiscordEmbedField>();

	if (match.bestOf)
		fields.push({
			name: 'Best of',
			value: String(match.bestOf),
		});

	if (match.scheduledAt) {
		const unix = Math.floor(new Date(match.scheduledAt).getTime() / 1000);
		fields.push({
			name: 'Scheduled',
			value: `<t:${unix}:F>`,
		});
	}

	const stream = match.streams.find((s) => isTwitchUrl(s.url));
	if (stream)
		fields.push({
			name: 'Stream',
			value: `[${stream.name}](${stream.url})`,
		});

	if (match.patch)
		fields.push({
			inline: true,
			name: 'Patch',
			value: match.patch,
		});

	for (const map of match.maps) {
		fields.push({
			inline: true,
			name: `Map ${map.mapNumber}`,
			value: map.mapName ?? 'TBD',
		});
	}

	const embed: DiscordEmbed = {
		author: {
			icon_url: match.eventLogo,
			name: match.eventName ?? 'VLR.gg',
		},
		color: 0xfe5360,
		fields,
		footer: {
			text: READABLE_EVENT_STATUS.live,
		},
		timestamp: new Date().toISOString(),
		title: `${match.team1.name} vs ${match.team2.name}`,
		url: match.url,
	};

	return embed;
}

/** Formats a map's final score, e.g. `13-2` */
function formatMapScore(t1: { total?: number }, t2: { total?: number }): string {
	return `${t1.total ?? '?'}-${t2.total ?? '?'}`;
}

/**
 * Builds the Discord embed announcing a finished match with per-map scores.
 *
 * @param match - The parsed match to announce.
 *
 * @returns The Discord embed describing the completed match.
 */
export function buildMatchCompleteEmbed(match: Match): DiscordEmbed {
	const t1Score = match.team1.score ?? 0;
	const t2Score = match.team2.score ?? 0;

	const fields = new Array<DiscordEmbedField>(
		{
			inline: true,
			name: match.team1.name,
			value: String(t1Score),
		},
		{
			inline: true,
			name: match.team2.name,
			value: String(t2Score),
		},
		{
			inline: true,
			name: '',
			value: '',
		},
	);

	for (const map of match.maps) {
		fields.push({
			inline: true,
			name: map.mapName ?? `Map ${map.mapNumber}`,
			value: formatMapScore(map.team1Score, map.team2Score),
		});
	}

	return {
		author: {
			icon_url: match.eventLogo,
			name: match.eventName ?? 'VLR.gg',
		},
		color: 0xfe5360,
		fields,
		footer: {
			text: READABLE_EVENT_STATUS.completed,
		},
		timestamp: new Date().toISOString(),
		title: `${match.team1.name} vs ${match.team2.name}`,
		url: match.url,
	};
}

interface SendDiscordEmbedOptions {
	/**
	 * Mention `@here` in the message body so online channel members are pinged.
	 * Defaults to `false`.
	 */
	pingHere?: boolean;
}

interface DiscordWebhookPayload {
	allowed_mentions?: {
		parse: Array<'everyone' | 'roles' | 'users'>;
	};
	content?: string;
	embeds: Array<DiscordEmbed>;
}

/**
 * Posts an embed to a Discord webhook, optionally pinging `@here`.
 *
 * @param webhookUrl - The Discord webhook URL to post to.
 * @param embed - The embed to send.
 * @param options - Send options, e.g. `pingHere` to mention `@here`.
 *
 * @returns A promise that resolves once the webhook request completes.
 */
export async function sendDiscordEmbed(
	webhookUrl: string,
	embed: DiscordEmbed,
	options: SendDiscordEmbedOptions = {},
): Promise<void> {
	const payload: DiscordWebhookPayload = {
		embeds: [embed],
	};
	if (options.pingHere) {
		payload.content = '@here';
		payload.allowed_mentions = { parse: ['everyone'] };
	}

	const result = await safeFetch(webhookUrl, {
		body: JSON.stringify(payload),
		headers: {
			'Content-Type': 'application/json',
		},
		method: 'POST',
	});

	if (result.isErr()) {
		const message = matchError(result.error, {
			HttpError: (e) => `Discord webhook failed: ${e.status} ${e.statusText}`,
			NetworkError: (e) => `Discord webhook request failed: ${e.message}`,
		});
		console.error(message);
	}
}
