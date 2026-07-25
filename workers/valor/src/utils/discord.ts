import { safeFetch } from '@result/fetch';
import type {
	MatchStatus,
	MatchVetoAction,
	ParsedMatch as Match,
} from '@vlr-gg/parser/types';
import { matchError } from 'better-result';
import type { ActiveRoundInfo } from '~/utils/match-tracker-helpers';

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
 * Formats a single veto step as an embed line, e.g. `KRX ban Split`
 *
 * @param veto - The veto action to format.
 *
 * @returns The formatted line.
 */
function formatVetoAction(veto: MatchVetoAction): string {
	if (veto.action === 'remains') return `${veto.map} remains`;
	return `${veto.teamShort} ${veto.action} ${veto.map}`;
}

/**
 * Compact team label — the team tag (e.g. `KRX`) when the parser found
 * one, otherwise the full name.
 *
 * @param team - The team to label.
 *
 * @returns The compact label.
 */
function teamLabel(team: Match['team1']): string {
	return team.tag ?? team.name;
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

	if (match.vetoes.length > 0)
		fields.push({
			name: 'Map Veto',
			value: match.vetoes.map(formatVetoAction).join('\n'),
		});

	// Per-map fields carry no information beyond the veto until at least one
	// map name is known, so suppress the "Map N: TBD" rows in that case.
	const hasKnownMap = match.maps.some(
		(map) => map.mapName && map.mapName.toLowerCase() !== 'tbd',
	);
	if (hasKnownMap || match.vetoes.length === 0) {
		for (const map of match.maps) {
			fields.push({
				inline: true,
				name: `Map ${map.mapNumber}`,
				value: map.mapName ?? 'TBD',
			});
		}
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
			text:
				match.status === 'forfeited'
					? READABLE_EVENT_STATUS.forfeited
					: READABLE_EVENT_STATUS.completed,
		},
		timestamp: new Date().toISOString(),
		title: `${match.team1.name} vs ${match.team2.name}`,
		url: match.url,
	};
}

/**
 * Builds the live-scoreboard embed used to edit the match-start message
 * in place as rounds complete.
 *
 * @param match - The latest parsed match state.
 * @param round - The active map/round info driving the update.
 *
 * @returns The Discord embed with the current series and per-map scores.
 */
export function buildLiveScoreboardEmbed(
	match: Match,
	round: ActiveRoundInfo,
): DiscordEmbed {
	const fields = new Array<DiscordEmbedField>();

	for (const map of match.maps) {
		const played = (map.team1Score.total ?? 0) + (map.team2Score.total ?? 0) > 0;
		if (!played) continue;

		const live = map.mapNumber === round.mapNumber;
		fields.push({
			inline: true,
			name: `${map.mapName ?? `Map ${map.mapNumber}`}${live ? ' 🔴' : ''}`,
			value: formatMapScore(map.team1Score, map.team2Score),
		});
	}

	const stream = match.streams.find((s) => isTwitchUrl(s.url));
	if (stream)
		fields.push({
			name: 'Stream',
			value: `[${stream.name}](${stream.url})`,
		});

	return {
		author: {
			icon_url: match.eventLogo,
			name: match.eventName ?? 'VLR.gg',
		},
		color: 0xfe5360,
		description: `**${teamLabel(match.team1)} ${match.team1.score ?? 0} : ${match.team2.score ?? 0} ${teamLabel(match.team2)}**`,
		fields,
		footer: {
			text: `Live — Map ${round.mapNumber}, Round ${round.roundNumber}`,
		},
		timestamp: new Date().toISOString(),
		title: `${match.team1.name} vs ${match.team2.name}`,
		url: match.url,
	};
}

/**
 * Builds the embed announcing a completed map within a live series.
 *
 * @param match - The latest parsed match state.
 * @param mapNumber - The 1-based number of the map that just finished.
 *
 * @returns The Discord embed, or `null` when the map is missing from the parse.
 */
export function buildMapCompleteEmbed(
	match: Match,
	mapNumber: number,
): DiscordEmbed | null {
	const map = match.maps.find((m) => m.mapNumber === mapNumber);
	if (!map) return null;

	const lines = new Array<string>(
		`**${map.mapName ?? `Map ${mapNumber}`}** — ${formatMapScore(map.team1Score, map.team2Score)}`,
		`Series: ${teamLabel(match.team1)} ${match.team1.score ?? 0} : ${match.team2.score ?? 0} ${teamLabel(match.team2)}`,
	);

	const topPerformer = map.playerStats.reduce<(typeof map.playerStats)[number] | null>(
		(best, player) => {
			if (player.acs === undefined) return best;
			if (best?.acs === undefined || player.acs > best.acs) return player;
			return best;
		},
		null,
	);
	if (topPerformer)
		lines.push(
			`Top: ${topPerformer.playerName} — ${topPerformer.kills ?? 0}/${topPerformer.deaths ?? 0}/${topPerformer.assists ?? 0} (${topPerformer.acs} ACS)`,
		);

	return {
		author: {
			icon_url: match.eventLogo,
			name: match.eventName ?? 'VLR.gg',
		},
		color: 0xfe5360,
		description: lines.join('\n'),
		footer: {
			text: `Map ${mapNumber} Complete`,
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
 * Sends with `?wait=true` so Discord returns the created message, whose
 * id callers can use with {@link editDiscordEmbed} to update the message
 * in place later.
 *
 * @param webhookUrl - The Discord webhook URL to post to.
 * @param embed - The embed to send.
 * @param options - Send options, e.g. `pingHere` to mention `@here`.
 *
 * @returns The created message id, or `null` when the send failed or the
 * response had no id.
 */
export async function sendDiscordEmbed(
	webhookUrl: string,
	embed: DiscordEmbed,
	options: SendDiscordEmbedOptions = {},
): Promise<string | null> {
	const payload: DiscordWebhookPayload = {
		embeds: [embed],
	};
	if (options.pingHere) {
		payload.content = '@here';
		payload.allowed_mentions = { parse: ['everyone'] };
	}

	const url = new URL(webhookUrl);
	url.searchParams.set('wait', 'true');

	const result = await safeFetch(url, {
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
		return null;
	}

	try {
		const message = (await result.value.json()) as { id?: unknown };
		return typeof message.id === 'string' ? message.id : null;
	} catch {
		return null;
	}
}

/**
 * Edits a previously-sent webhook message's embed in place.
 *
 * @param webhookUrl - The Discord webhook URL the message was sent to.
 * @param messageId - The id returned by {@link sendDiscordEmbed}.
 * @param embed - The replacement embed.
 *
 * @returns A promise that resolves once the edit request completes.
 */
export async function editDiscordEmbed(
	webhookUrl: string,
	messageId: string,
	embed: DiscordEmbed,
): Promise<void> {
	const url = new URL(webhookUrl);
	url.pathname = `${url.pathname}/messages/${messageId}`;

	const result = await safeFetch(url, {
		body: JSON.stringify({ embeds: [embed] }),
		headers: {
			'Content-Type': 'application/json',
		},
		method: 'PATCH',
	});

	if (result.isErr()) {
		const message = matchError(result.error, {
			HttpError: (e) => `Discord webhook edit failed: ${e.status} ${e.statusText}`,
			NetworkError: (e) => `Discord webhook edit request failed: ${e.message}`,
		});
		console.error(message);
	}
}

/**
 * Posts a plain-text operational message to a webhook (no embed, no pings).
 *
 * Used for tracker health alerts rather than fan-facing announcements.
 *
 * @param webhookUrl - The Discord webhook URL to post to.
 * @param content - The message text.
 *
 * @returns A promise that resolves once the webhook request completes.
 */
export async function sendOpsMessage(webhookUrl: string, content: string): Promise<void> {
	const result = await safeFetch(webhookUrl, {
		body: JSON.stringify({ content }),
		headers: {
			'Content-Type': 'application/json',
		},
		method: 'POST',
	});

	if (result.isErr()) {
		const message = matchError(result.error, {
			HttpError: (e) => `Ops webhook failed: ${e.status} ${e.statusText}`,
			NetworkError: (e) => `Ops webhook request failed: ${e.message}`,
		});
		console.error(message);
	}
}
