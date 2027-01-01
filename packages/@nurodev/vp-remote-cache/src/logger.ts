import { createLogger } from '@nurodev/workers-utils/logger';

export const logger = createLogger({
	category: 'vp-remote-cache',
	loggers: {
		auth: {},
		cleanup: {},
		router: {},
		store: {},
	},
	lowestLevel: 'info',
});
