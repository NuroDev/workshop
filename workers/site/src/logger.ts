import { createLogger } from '@nurodev/workers-utils/logger';

export const logger = createLogger({
	category: 'site',
	loggers: {},
	lowestLevel: 'info',
});
