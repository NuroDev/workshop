import { ScheduleController } from '@nurodev/worker-utils';
import { meterBlobUsage } from '~/jobs/blob-metering';
import { cleanupStaleProvisioning } from '~/jobs/cleanup';
import { verifyPendingDomains } from '~/jobs/dns-verification';

export const scheduledHandler = new ScheduleController().task('0 * * * *', async () => {
	await Promise.all([
		verifyPendingDomains(),
		meterBlobUsage(),
		cleanupStaleProvisioning(),
	]);
});
