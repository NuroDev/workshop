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

	await Promise.all(
		matches.map(async (match) => {
			const stub = ctx.env.MATCH_TRACKER.getByName(`match-${match.id}`);
			await stub.schedule(match.id, match.slug, match.status === 'live');
		}),
	);

	console.log(
		`Scheduled ${matches.length} matches (${matches.filter((m) => m.status === 'live').length} live, ${matches.filter((m) => m.status === 'upcoming').length} upcoming)`,
	);
});

export const scheduled = new ScheduleController().handler('0 * * * *', scheduleMatches);
