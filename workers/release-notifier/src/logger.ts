import { createLogger } from '@nurodev/workers-utils/logger';

export const logger = createLogger({
	category: 'release-notifier',
	loggers: {},
	lowestLevel: 'info',
});
