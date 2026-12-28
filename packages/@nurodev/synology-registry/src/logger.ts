import { createLogger } from '@nurodev/workers-utils/logger';

export const logger = createLogger({
	category: 'synology-registry',
	loggers: {
		digest: {},
		router: {},
	},
	lowestLevel: 'info',
});
