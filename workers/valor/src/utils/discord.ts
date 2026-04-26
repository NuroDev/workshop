import { MatchStatus, ParsedMatch as Match } from '@valor/parser/types';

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
	completed: 'Match Complete',
	live: 'Match Started',
	upcoming: 'Upcoming Match',
} satisfies Record<MatchStatus, string>;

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

	if (match.patch)
		fields.push({
			inline: true,
			name: 'Patch',
			value: match.patch,
		});

	if (match.team1.score !== undefined || match.team2.score !== undefined) {
		fields.push(
			{
				inline: true,
				name: match.team1.name,
				value: String(match.team1.score ?? 0),
			},
			{
				inline: true,
				name: match.team2.name,
				value: String(match.team2.score ?? 0),
			},
			{
				inline: true,
				name: '',
				value: '',
			},
		);
	}

	for (const map of match.maps) {
		fields.push({
			inline: true,
			name: map.mapName ?? `Map ${map.mapNumber}`,
			value: formatMapScore(map.team1Score, map.team2Score),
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

export interface SendDiscordEmbedOptions {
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

	const response = await fetch(webhookUrl, {
		body: JSON.stringify(payload),
		headers: {
			'Content-Type': 'application/json',
		},
		method: 'POST',
	});
	if (!response.ok)
		console.error(
			`Discord webhook failed: ${response.status} ${response.statusText}`,
		);
}
