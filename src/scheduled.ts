import { getLogger } from '@logtape/logtape';
// import { scheduleMatches } from '~/utils/matches';

import { defineTask, ScheduleController } from '~/utils/scheduled';

const logger = getLogger(['valor', 'scheduled']);

const scheduleMatchesTask = defineTask(async (_ctx) => {
	logger.info('Scheduling matches...');
	// await scheduleMatches(ctx.env);
});

export const scheduled = new ScheduleController()
	//
	.handler('0 * * * *', scheduleMatchesTask);
