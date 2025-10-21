import {
	ansiColorFormatter,
	configureSync,
	getConsoleSink,
	getLogger,
} from '@logtape/logtape';

configureSync({
	loggers: [
		{
			category: ['logtape', 'meta'],
			lowestLevel: 'warning',
			sinks: ['console'],
		},
		{
			category: 'valor',
			lowestLevel: 'debug',
			sinks: ['console'],
		},
	],
	sinks: {
		console: getConsoleSink({
			formatter: ansiColorFormatter,
		}),
	},
});

const baseLogger = getLogger(['valor']);
const scheduledLogger = baseLogger.getChild('scheduled');
const workflowsLogger = baseLogger.getChild('workflows');

export const logger = {
	scheduled: {
		events: scheduledLogger.getChild('events'),
		news: scheduledLogger.getChild('news'),
	},
	workflows: {
		events: workflowsLogger.getChild('events'),
		news: workflowsLogger.getChild('news'),
	},
};
