import type { Match } from '@valor/workflows';

interface DiscordEmbed {
	color?: number;
	description?: string;
	fields?: Array<{
		inline?: boolean;
		name: string;
		value: string;
	}>;
	title?: string;
	url?: string;
}

export function buildMatchStartEmbed(match: Match): DiscordEmbed {
	const bestOf = match.bestOf ? `BO${match.bestOf}` : '';

	return {
		color: 0x57f287, // Green
		description: [`**${match.team1.name}** vs **${match.team2.name}**`, bestOf]
			.filter(Boolean)
			.join(' · '),
		title: 'Match Started',
		url: match.url,
	};
}

export function buildMatchCompleteEmbed(match: Match): DiscordEmbed {
	const t1Score = match.team1.score ?? 0;
	const t2Score = match.team2.score ?? 0;
	const mapResults = match.maps
		.map((map) => {
			const name = map.mapName ?? `Map ${map.mapNumber}`;
			const t1 = map.team1Score.total ?? '?';
			const t2 = map.team2Score.total ?? '?';
			return `${name}: ${t1} - ${t2}`;
		})
		.join('\n');

	return {
		color: 0xed4245, // Red
		description: `**${match.team1.name}** ${t1Score} - ${t2Score} **${match.team2.name}**`,
		fields: mapResults ? [{ name: 'Map Results', value: mapResults }] : undefined,
		title: 'Match Completed',
		url: match.url,
	};
}

export async function sendDiscordEmbed(
	webhookUrl: string,
	embed: DiscordEmbed,
): Promise<void> {
	const response = await fetch(webhookUrl, {
		body: JSON.stringify({ embeds: [embed] }),
		headers: { 'Content-Type': 'application/json' },
		method: 'POST',
	});

	if (!response.ok) {
		console.error(
			`Discord webhook failed: ${response.status} ${response.statusText}`,
		);
	}
}
