import { configureSync, getConsoleSink } from '@logtape/logtape';
import { app } from '~/router';
import { scheduled } from '~/scheduled';

configureSync({
	loggers: [
		{
			category: ['logtape', 'meta'],
			lowestLevel: 'warning',
			sinks: ['console'],
		},
		{
			category: ['valor'],
			lowestLevel: 'debug',
			sinks: ['console'],
		},
	],
	reset: true,
	sinks: {
		console: getConsoleSink(),
	},
});

export default {
	fetch: app.fetch,
	scheduled: scheduled.process,
} satisfies ExportedHandler<Env>;

export { MatchTracker } from '~/durable-objects/match-tracker';
