import { scheduleMatches } from '~/utils/matches';
import { ScheduleController } from '~/utils/scheduled';

export const scheduled = new ScheduleController()
	//
	.handler('0 * * * *', async () => {
		await scheduleMatches();
	});
