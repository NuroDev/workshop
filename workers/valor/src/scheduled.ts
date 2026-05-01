import { ScheduleController } from '@workers/utils';
import { scheduleMatches } from '~/utils/matches';

export const scheduled = new ScheduleController()
	//
	.task('0 * * * *', async () => {
		await scheduleMatches();
	});
