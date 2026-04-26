import { ScheduleController } from '@nurodev/worker-utils';

export const scheduled = new ScheduleController().task('0 * * * *', async ({ env }) => {
	await env.MATCH_TRACKER.createBatch([
		{
			id: `match-649783`,
			params: { matchId: 649783 },
		},
	]);
});
