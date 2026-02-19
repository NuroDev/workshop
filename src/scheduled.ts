import { setTimeout } from 'node:timers/promises';
import { parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';

import { defineTask, ScheduleController } from '~/utils/scheduled';

const scheduleMatches = defineTask(async (ctx) => {
	const response = await client.matches.$get({ query: {} });
	const html = await response.text();
	const result = parseMatchList(html);
	if (result.isErr()) throw result.error;

	const matches = result.value.filter(
		(match) => match.status === 'live' || match.status === 'upcoming',
	);

	for (const match of matches) {
		const stub = ctx.env.MATCH_TRACKER.getByName(`match-${match.id}`);
		await stub.schedule(match);

		const duration = Math.floor(Math.random() * 10 + 1) * 1000;
		await setTimeout(duration);
	}

	console.log(
		`Scheduled ${matches.length} matches (${matches.filter((m) => m.status === 'live').length} live, ${matches.filter((m) => m.status === 'upcoming').length} upcoming)`,
	);
});

export const scheduled = new ScheduleController().handler('0 * * * *', scheduleMatches);
