import { configureSync, getConfig, getLogger } from '@logtape/logtape';
import type { LogRecord } from '@logtape/logtape';
import { it, vi } from 'vite-plus/test';

it('leaves the LogTape config of the Worker in place', async ({
	expect,
	onTestFinished,
}) => {
	const previous = getConfig();
	onTestFinished(() => {
		if (previous) {
			configureSync({
				...previous,
				reset: true,
			});
		}
	});

	const records: Array<LogRecord> = [];
	configureSync({
		loggers: [
			{
				category: 'my-worker',
				sinks: ['records'],
			},
			{
				category: ['logtape', 'meta'],
				sinks: [],
			},
		],
		reset: true,
		sinks: {
			records: (record) => {
				records.push(record);
			},
		},
	});

	vi.resetModules();
	await import('#/index.ts');
	getLogger('my-worker').info('Still logged');

	expect(records).toEqual([
		expect.objectContaining({
			category: ['my-worker'],
			message: ['Still logged'],
		}),
	]);
});
