import { ConfigError, configureSync, getLogger, resetSync } from '@logtape/logtape';
import type { Logger } from '@logtape/logtape';
import { afterEach, beforeEach, describe, expectTypeOf, it, vi } from 'vite-plus/test';

import { createLogger, getWorkersLogsSink } from '#/logger.ts';
import type { StructuredLogger } from '#/logger.ts';

const APP_LOGGERS = {
	catalog: {
		digest: {},
	},
	router: {},
} as const;

function createAppLogger(): StructuredLogger<typeof APP_LOGGERS> {
	return createLogger({
		category: 'app',
		loggers: APP_LOGGERS,
		lowestLevel: 'info',
	});
}

describe('getWorkersLogsSink', () => {
	beforeEach(() => {
		configureSync({
			loggers: [
				{
					category: 'app',
					lowestLevel: 'debug',
					sinks: ['workers'],
				},
				{
					category: ['logtape', 'meta'],
					lowestLevel: 'warning',
					sinks: [],
				},
			],
			sinks: {
				workers: getWorkersLogsSink(),
			},
		});
	});

	afterEach(() => {
		resetSync();
		vi.restoreAllMocks();
	});

	it('logs one object with the properties, category, and rendered message', ({
		expect,
	}) => {
		const info = vi.spyOn(console, 'info').mockImplementation(() => {});

		getLogger(['app', 'router']).info('Built {count} items for {device}', {
			count: 3,
			device: 'ds920',
		});

		expect(info).toHaveBeenCalledExactlyOnceWith({
			category: 'app.router',
			count: 3,
			device: 'ds920',
			message: 'Built 3 items for ds920',
		});
	});

	it('renders non-string values in the message as JSON', ({ expect }) => {
		const info = vi.spyOn(console, 'info').mockImplementation(() => {});
		const user = {
			id: 1,
		};

		getLogger('app').info('Got {user}', {
			user,
		});

		expect(info).toHaveBeenCalledExactlyOnceWith({
			category: 'app',
			message: 'Got {"id":1}',
			user,
		});
	});

	it('keeps `category` and `message` when a property has the same name', ({
		expect,
	}) => {
		const info = vi.spyOn(console, 'info').mockImplementation(() => {});

		getLogger('app').info('Hello', {
			category: 'other',
			message: 'other',
		});

		expect(info).toHaveBeenCalledExactlyOnceWith({
			category: 'app',
			message: 'Hello',
		});
	});

	it.for([
		{
			level: 'debug',
			method: 'debug',
		},
		{
			level: 'info',
			method: 'info',
		},
		{
			level: 'warn',
			method: 'warn',
		},
		{
			level: 'error',
			method: 'error',
		},
		{
			level: 'fatal',
			method: 'error',
		},
	] as const)(
		'writes `$level` records with `console.$method`',
		({ level, method }, { expect }) => {
			const spy = vi.spyOn(console, method).mockImplementation(() => {});

			getLogger('app')[level]('Hello');

			expect(spy).toHaveBeenCalledOnce();
		},
	);
});

describe('createLogger', () => {
	afterEach(() => {
		resetSync();
		vi.restoreAllMocks();
	});

	it('logs from the root under its category', ({ expect }) => {
		const info = vi.spyOn(console, 'info').mockImplementation(() => {});
		const logger = createAppLogger();

		logger.info('Hello');

		expect(info).toHaveBeenCalledExactlyOnceWith({
			category: 'app',
			message: 'Hello',
		});
	});

	it('logs from a nested child under its full category', ({ expect }) => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const logger = createAppLogger();

		logger.catalog.digest.warn('Cache failed for {device}', {
			device: 'ds920',
		});

		expect(warn).toHaveBeenCalledExactlyOnceWith({
			category: 'app.catalog.digest',
			device: 'ds920',
			message: 'Cache failed for ds920',
		});
	});

	it('keeps LogTape methods working on children', ({ expect }) => {
		const info = vi.spyOn(console, 'info').mockImplementation(() => {});
		const logger = createAppLogger();

		logger.router
			.with({
				requestId: 'r1',
			})
			.getChild('match')
			.info('Hello');

		expect(info).toHaveBeenCalledExactlyOnceWith({
			category: 'app.router.match',
			message: 'Hello',
			requestId: 'r1',
		});
	});

	it('drops records below `lowestLevel`', ({ expect }) => {
		const debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
		const logger = createAppLogger();

		logger.router.debug('Hello');

		expect(debug).not.toHaveBeenCalled();
	});

	it("does not log LogTape's configuration notice", ({ expect }) => {
		const info = vi.spyOn(console, 'info').mockImplementation(() => {});

		createAppLogger();

		expect(info).not.toHaveBeenCalled();
	});

	it('leaves loggers from `getLogger` without children', ({ expect }) => {
		createAppLogger();

		expect('router' in getLogger('app')).toBe(false);
	});

	it('throws `ConfigError` when called twice', ({ expect }) => {
		createAppLogger();

		expect(createAppLogger).toThrow(ConfigError);
	});

	it('types each child as a logger with its own children', () => {
		const logger = createAppLogger();

		expectTypeOf(logger.catalog.digest).toExtend<Logger>();
		// @ts-expect-error -- Only defined children exist.
		expectTypeOf(logger.catalog.nope).toBeObject();
		resetSync();

		createLogger({
			category: 'app',
			loggers: {
				// @ts-expect-error -- A child named after a `Logger` member would shadow it.
				info: {},
			},
		});
	});
});
