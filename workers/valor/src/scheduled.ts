import { ScheduleController } from '@nurodev/worker-utils';
import { scheduleMatches } from '~/utils/matches';

export const scheduled = new ScheduleController()
	//
	.task('0 * * * *', async () => {
		await scheduleMatches();
	});
