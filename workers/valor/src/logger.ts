import { createLogger } from '@nurodev/workers-utils/logger';

export const logger = createLogger({
	category: 'valor',
	loggers: {
		workflow: {},
	},
	lowestLevel: 'info',
});
