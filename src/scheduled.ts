// import { scheduleMatches } from '~/utils/matches';

import { defineTask, ScheduleController } from '~/utils/scheduled';

const scheduleMatchesTask = defineTask(async (_ctx) => {
	console.log('[scheduled] Scheduling matches...');
	// await scheduleMatches(ctx.env);
});

export const scheduled = new ScheduleController()
	//
	.handler('0 * * * *', scheduleMatchesTask);
