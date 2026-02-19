import { setTimeout } from 'node:timers/promises';
import { parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';

import { defineTask, ScheduleController } from '~/utils/scheduled';

const scheduleMatches = defineTask(async (ctx) => {
	const response = await client.matches.$get({ query: {} });
	const html = await response.text();
	const result = parseMatchList(html);
	if (result.isErr()) throw result.error;

	const matches = result.value.filter((match) => {
		// Note: Some matches have their teams marked as "TBD" and so for now we need to skip them
		const hasValidTeams =
			match.teams[0].name !== null && match.teams[1].name !== null;

		const isLiveOrUpcoming = match.status === 'live' || match.status === 'upcoming';

		return isLiveOrUpcoming && hasValidTeams;
	});

	for (const match of matches) {
		const stub = ctx.env.MATCH_TRACKER.getByName(`match-${match.id}`);
		await stub.startTracking(match);

		// Stagger requests to avoid hammering VLR.gg
		const duration = Math.floor(Math.random() * 10 + 1) * 1000;
		await setTimeout(duration);
	}

	console.log(
		`Scheduled ${matches.length} matches (${matches.filter((m) => m.status === 'live').length} live, ${matches.filter((m) => m.status === 'upcoming').length} upcoming)`,
	);
});

export const scheduled = new ScheduleController().handler('0 * * * *', scheduleMatches);
