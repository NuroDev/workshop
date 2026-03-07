import type { Match } from '@valor/workflows';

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

export function buildMatchStartEmbed(match: Match): DiscordEmbed {
	const fields = new Array<DiscordEmbedField>();

	if (match.bestOf)
		fields.push({
			name: 'Best of',
			value: String(match.bestOf),
		});

	// TODO: Add more event details
	// TODO: Add a ling to the dynamically generated OpenGraoh image

	return {
		author: {
			// TODO: Add `icon_url` with event icon
			name: 'VLR.gg',
		},
		color: 0xfe5360,
		fields,
		footer: {
			text: 'Match Started',
		},
		timestamp: new Date().toISOString(),
		title: `${match.team1.name} vs ${match.team2.name}`,
		url: match.url,
	};
}

export function buildMatchCompleteEmbed(match: Match): DiscordEmbed {
	const t1Score = match.team1.score ?? 0;
	const t2Score = match.team2.score ?? 0;
	const _winner = t1Score > t2Score ? match.team1.name : match.team2.name;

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

	// Map results as inline fields for compact layout
	if (match.maps.length > 0) {
		for (const map of match.maps) {
			fields.push({
				inline: true,
				name: map.mapName ?? `Map ${map.mapNumber}`,
				value: `${map.team1Score.total ?? '?'} - ${map.team2Score.total ?? '?'}`,
			});
		}
	}

	// TODO: Add more event details
	// TODO: Add a ling to the dynamically generated OpenGraoh image

	return {
		author: {
			// TODO: Add `icon_url` with event icon
			name: 'VLR.gg',
		},
		color: 0xfe5360,
		footer: {
			text: 'Match Complete',
		},
		fields,
		title: `${match.team1.name} vs ${match.team2.name}`,
		timestamp: new Date().toISOString(),
		url: match.url,
	};
}

export async function sendDiscordEmbed(
	webhookUrl: string,
	embed: DiscordEmbed,
): Promise<void> {
	const response = await fetch(webhookUrl, {
		body: JSON.stringify({
			embeds: [embed],
		}),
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
