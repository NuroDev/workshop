import { createLogger } from '@nurodev/workers-utils/logger';

export const logger = createLogger({
	category: 'syno-registry',
	loggers: {
		digest: {},
		router: {},
	},
	lowestLevel: 'info',
});
