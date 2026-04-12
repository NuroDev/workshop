import { ScheduleController } from '@nurodev/worker-utils';
import { meterBlobUsageAndEnforceQuotas } from '~/jobs/blob-metering';
import { cleanupStaleProvisioning } from '~/jobs/cleanup';
import { verifyPendingDomains } from '~/jobs/dns-verification';

export const scheduledHandler = new ScheduleController().task('0 * * * *', async () => {
	await Promise.all([
		verifyPendingDomains(),
		meterBlobUsageAndEnforceQuotas(),
		cleanupStaleProvisioning(),
	]);
});
