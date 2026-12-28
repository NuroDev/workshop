import { createLogger } from '@nurodev/workers-utils/logger';

export const logger = createLogger({
	category: 'build-notifier',
	loggers: {},
	lowestLevel: 'info',
});
