import { createLogger } from '@nurodev/workers-utils/logger';

export const logger = createLogger({
	category: 'cf-careers-forwarder',
	loggers: {
		router: {},
	},
	lowestLevel: 'info',
});
