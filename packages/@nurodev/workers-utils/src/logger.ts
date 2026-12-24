import { configureSync, getConsoleSink, getLogger } from '@logtape/logtape';
import type { Config, LogLevel, Logger, Sink } from '@logtape/logtape';
import { Result } from 'better-result';

/**
 * The names of a logger's children, each mapping to the names of its own children.
 */
export interface LoggerTree {
	readonly [name: string]: LoggerTree;
}

/**
 * A LogTape {@link Logger} with one property per child in its {@link LoggerTree}.
 */
export type StructuredLogger<T extends LoggerTree> = Logger & {
	readonly [K in keyof T]: StructuredLogger<T[K]>;
};

type NonShadowingLoggerTree<T> = {
	readonly [K in keyof T]: K extends keyof Logger
		? never
		: NonShadowingLoggerTree<T[K]>;
};

export interface CreateLoggerOptions<T extends LoggerTree> {
	/**
	 * The root category, usually the Worker's name.
	 */
	category: string;

	/**
	 * Carries context set with LogTape's `withContext`, such as a request ID, into every
	 * record logged inside it. Pass `new AsyncLocalStorage()` from `node:async_hooks`,
	 * which needs a compatibility date of `2026-08-04` or later, or the `nodejs_als`
	 * flag.
	 */
	contextLocalStorage?: Config<string, string>['contextLocalStorage'];

	/**
	 * The child loggers, nested to any depth. Use `{}` for a child without children.
	 */
	loggers: T & NonShadowingLoggerTree<T>;

	/**
	 * The lowest level logged. Defaults to LogTape's default, `trace`.
	 */
	lowestLevel?: LogLevel;
}

interface SerializedError {
	cause: unknown;
	message: string;
	name: string;
	stack: string | undefined;
}

function serializeError(error: Error): SerializedError {
	return {
		cause: error.cause instanceof Error ? serializeError(error.cause) : error.cause,
		message: error.message,
		name: error.name,
		stack: error.stack,
	};
}

function renderValue(value: unknown): string {
	if (typeof value === 'string') return value;
	if (value instanceof Error) return String(value);
	return Result.try(() => JSON.stringify(value)).unwrapOr(String(value));
}

/**
 * Creates a LogTape sink that writes each record to the console as one object, so Workers
 * Logs indexes the record's properties as fields.
 *
 * The object holds the record's properties, its `category` joined with `.`, and its
 * rendered `message`. The log level picks the console method. An `Error` property becomes
 * its `name`, `message`, `stack`, and `cause`, which `JSON` would otherwise drop.
 *
 * ```ts
 * import { configureSync, getLogger } from '@logtape/logtape';
 * import { getWorkersLogsSink } from '@nurodev/workers-utils/logger';
 *
 * configureSync({
 * 	loggers: [{ category: 'my-worker', lowestLevel: 'info', sinks: ['workers'] }],
 * 	sinks: { workers: getWorkersLogsSink() },
 * });
 *
 * const logger = getLogger(['my-worker', 'router']);
 * logger.info('Built catalog for {device}', { device: 'ds920' });
 * // console.info({ category: 'my-worker.router', device: 'ds920', message: 'Built catalog for ds920' })
 * ```
 *
 * @returns A synchronous sink, so nothing needs flushing before the request ends.
 */
export function getWorkersLogsSink(): Sink {
	return getConsoleSink({
		formatter: (record) => [
			{
				...Object.fromEntries(
					Object.entries(record.properties).map(([key, value]) => [
						key,
						value instanceof Error ? serializeError(value) : value,
					]),
				),
				category: record.category.join('.'),
				message: record.message.map(renderValue).join(''),
			},
		],
	});
}

function isLoggerKey(logger: Logger, key: string | symbol): key is keyof Logger {
	return key in logger;
}

// An overload instead of `as StructuredLogger<T>`, which hangs the type-aware linter.
function toStructuredLogger<T extends LoggerTree>(
	logger: Logger,
	tree: T,
): StructuredLogger<T>;

function toStructuredLogger(logger: Logger, tree: LoggerTree): Logger {
	const children = new Map(
		Object.entries(tree).map(([name, subtree]) => [
			name,
			toStructuredLogger(logger.getChild(name), subtree),
		]),
	);

	// LogTape's logger keeps `#private` fields, so methods must run against the real
	// instance, not the Proxy.
	return new Proxy(logger, {
		get: (target, key) => {
			const child = typeof key === 'string' ? children.get(key) : undefined;
			if (child) return child;

			const value = isLoggerKey(target, key) ? target[key] : undefined;
			return typeof value === 'function' ? value.bind(target) : value;
		},
	});
}

/**
 * Configures LogTape to write to Workers Logs and returns a typed tree of loggers.
 *
 * Each child is a LogTape {@link Logger} for its category, so `logger.catalog.digest`
 * logs under `my-worker.catalog.digest`. LogTape's internal diagnostics are logged at
 * `warning` and above to the same sink.
 *
 * Call it at module scope. LogTape's configuration is global, so a later call replaces
 * it, which keeps a dev server's hot reload of the calling module working.
 *
 * ```ts
 * import { createLogger } from '@nurodev/workers-utils/logger';
 *
 * export const logger = createLogger({
 * 	category: 'my-worker',
 * 	loggers: { catalog: { digest: {} }, router: {} },
 * 	lowestLevel: 'info',
 * });
 *
 * logger.catalog.digest.warn('Digest cache failed for {device}', {
 * 	device: 'ds920',
 * });
 * // console.warn({ category: 'my-worker.catalog.digest', device: 'ds920', message: 'Digest cache failed for ds920' })
 * ```
 *
 * @param options - The root category, the child loggers, and the lowest level logged
 * @returns The root logger, with each child as a property
 */
export function createLogger<const T extends LoggerTree>(
	options: CreateLoggerOptions<T>,
): StructuredLogger<T> {
	configureSync({
		contextLocalStorage: options.contextLocalStorage,
		loggers: [
			{
				category: options.category,
				lowestLevel: options.lowestLevel,
				sinks: ['workers'],
			},
			{
				category: ['logtape', 'meta'],
				lowestLevel: 'warning',
				sinks: ['workers'],
			},
		],
		reset: true,
		sinks: {
			workers: getWorkersLogsSink(),
		},
	});

	// An explicit `T`: inferring `T & NonShadowingLoggerTree<T>` here hangs the type-aware linter.
	return toStructuredLogger<T>(getLogger(options.category), options.loggers);
}
