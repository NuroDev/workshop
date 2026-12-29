import type { StandardSchemaV1 } from '@standard-schema/spec';
import { Result, TaggedError } from 'better-result';
import type { AnyTaggedError } from 'better-result';
import { env as workerEnv } from 'cloudflare:workers';

const RETRY_DELAY_SECONDS = 30;
const MAX_RETRY_DELAY_SECONDS = 15 * 60;

export interface QueueBody {
	payload?: unknown;
	type: string;
}

class PayloadValidationError extends TaggedError('PayloadValidationError')<{
	issues: ReadonlyArray<StandardSchemaV1.Issue>;
	message: string;
	type: string;
}> {
	constructor(args: { issues: ReadonlyArray<StandardSchemaV1.Issue>; type: string }) {
		super({
			issues: args.issues,
			message: `Invalid payload for message type ${args.type}: ${args.issues.map((issue) => issue.message).join(', ')}`,
			type: args.type,
		});
	}
}

type KeysOfType<T, V> = {
	[K in keyof T]: T[K] extends V ? K : never;
}[keyof T];

interface BaseQueueContext<E> {
	env: E;
	executionCtx: ExecutionContext;
	message: Message<QueueBody>;
}

type QueueContext<E, P = never> = [P] extends [never]
	? BaseQueueContext<E>
	: [P] extends [undefined]
		? BaseQueueContext<E>
		: BaseQueueContext<E> & { payload: P };

/**
 * What a queue handler returns. An `Err` retries the message, and anything else acks it.
 */
export type QueueHandlerResult = Result<unknown, AnyTaggedError> | void;

type EmptyQueueHandler<E> = (
	context: QueueContext<E>,
) => QueueHandlerResult | Promise<QueueHandlerResult>;

type SchemaQueueHandler<E, S extends StandardSchemaV1> = (
	context: QueueContext<E, StandardSchemaV1.InferOutput<S>>,
) => QueueHandlerResult | Promise<QueueHandlerResult>;

type PayloadQueueHandler<E, P> = (
	context: QueueContext<E, P>,
) => QueueHandlerResult | Promise<QueueHandlerResult>;

type AnyQueueHandler<E> =
	| EmptyQueueHandler<E>
	| SchemaQueueHandler<E, StandardSchemaV1>
	| PayloadQueueHandler<E, unknown>;

type SendMethods<H extends Record<string, unknown>> = {
	[K in keyof H]: H[K] extends void
		? () => Promise<void>
		: H[K] extends undefined
			? () => Promise<void>
			: (payload: H[K], options?: QueueSendOptions) => Promise<void>;
};

type BatchMessageItem<T> = T extends void
	? { options?: QueueSendOptions }
	: { payload: T; options?: QueueSendOptions };

type BatchMethods<H extends Record<string, unknown>> = {
	[K in keyof H]: (messages: Array<BatchMessageItem<H[K]>>) => Promise<void>;
};

/**
 * Where {@link QueueController} reports the messages it retries. `console` and a LogTape
 * `Logger`, such as one from `createLogger` in `@nurodev/workers-utils/logger`, both
 * fit.
 */
export interface QueueLogger {
	error: (message: string, properties: { error?: unknown; type: string }) => void;
}

export interface QueueControllerOptions {
	/**
	 * Reports the messages that are retried. Defaults to `console`.
	 */
	logger?: QueueLogger;
}

/**
 * Controller for producing and consuming typed Cloudflare Queue messages.
 *
 * Handlers are registered against a message `type` string, optionally with a [Standard
 * Schema](https://standardschema.dev) validator for the payload. The registered types are
 * tracked in the instance type, so `send` and `batch` expose one type-safe method per
 * registered message type.
 *
 * Messages are acked once their handler resolves, and retried if the handler returns an
 * `Err` or throws, the payload fails validation, or no handler is registered for the
 * message type. The first retry comes after 30 seconds. Each later one waits twice as
 * long as the one before, up to 15 minutes.
 *
 * Pass `null` as the binding in a Worker that only consumes its queue. `send` and `batch`
 * then throw, because there is no queue to send to.
 *
 * ```ts
 * import { z } from 'zod';
 *
 * const app = new QueueController('MY_QUEUE')
 * 	.handler('pruneCache', async (c) => {
 * 		await c.env.CACHE.delete('key');
 * 	})
 * 	.handler('sendEmail', z.object({ to: z.string() }), async (c) => {
 * 		// `c.payload` is typed as `{ to: string }`
 * 		console.info(`Emailing ${c.payload.to}`);
 * 	});
 *
 * export default {
 * 	queue: app.queue,
 * } satisfies ExportedHandler<Env>;
 * ```
 *
 * ```ts
 * // Producing messages from anywhere in the worker
 * await app.send.pruneCache();
 * await app.send.sendEmail({ to: 'hello@example.com' }, { delaySeconds: 60 });
 *
 * await app.batch.sendEmail([
 * 	{ payload: { to: 'a@example.com' } },
 * 	{ payload: { to: 'b@example.com' }, options: { delaySeconds: 60 } },
 * ]);
 * ```
 *
 * @template E - The environment bindings type (defaults to `Cloudflare.Env`)
 * @template H - Map of registered message types to their payloads (inferred)
 */
export class QueueController<
	E = Cloudflare.Env,
	// oxlint-disable-next-line typescript/no-empty-object-type -- A new controller has no handlers.
	H extends Record<string, unknown> = {},
> {
	private readonly _binding: KeysOfType<E, Queue> | null;
	private readonly _handlers = new Map<string, AnyQueueHandler<E>>();
	private readonly _logger: QueueLogger;
	private readonly _schemas = new Map<string, StandardSchemaV1>();

	constructor(
		binding: NoInfer<KeysOfType<E, Queue>> | null,
		options: QueueControllerOptions = {},
	) {
		this._binding = binding;
		this._logger = options.logger ?? console;
	}

	handler<T extends string>(
		type: T,
		handler: EmptyQueueHandler<E>,
	): QueueController<E, H & Record<T, void>>;

	handler<T extends string, S extends StandardSchemaV1>(
		type: T,
		schema: S,
		handler: SchemaQueueHandler<E, S>,
	): QueueController<E, H & Record<T, StandardSchemaV1.InferOutput<S>>>;

	handler<T extends string, S extends StandardSchemaV1>(
		type: T,
		...args:
			| [handler: EmptyQueueHandler<E>]
			| [schema: S, handler: SchemaQueueHandler<E, S>]
	): QueueController<
		E,
		H & Record<T, S extends StandardSchemaV1 ? StandardSchemaV1.InferOutput<S> : void>
	> {
		if (args.length === 1) {
			this._handlers.set(type, args[0]);
			return this;
		}

		const [schema, handler] = args;
		this._schemas.set(type, schema);
		this._handlers.set(type, handler);

		return this;
	}

	private get _queue(): Queue {
		if (this._binding === null) {
			// oxlint-disable-next-line nurodev/result/no-throw -- Sending without a queue is a mistake in the code, not a failure to handle.
			throw new Error('This QueueController has no queue binding to send to');
		}

		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `E` is a type parameter, so the type of the runtime `env` cannot prove the binding is a queue.
		const queues = workerEnv as Record<KeysOfType<E, Queue>, Queue>;
		return queues[this._binding];
	}

	private async _handleMessage(
		handler: AnyQueueHandler<E>,
		{ env, executionCtx, message }: BaseQueueContext<E>,
	): Promise<Result<unknown, AnyTaggedError>> {
		const { payload, type } = message.body;
		const schema = this._schemas.get(type);

		const outcome = await Result.tryPromise(
			async (): Promise<Result<unknown, AnyTaggedError>> => {
				const validation = await schema?.['~standard'].validate(payload);
				if (validation?.issues) {
					return Result.err(
						new PayloadValidationError({
							issues: validation.issues,
							type,
						}),
					);
				}

				const handled = await handler({
					env,
					executionCtx,
					message,
					payload: validation ? validation.value : payload,
				});

				return handled ?? Result.ok();
			},
		);

		return outcome.andThen((result) => result);
	}

	get queue(): ExportedHandlerQueueHandler<E, QueueBody> {
		return async (batch, env, ctx) => {
			for (const message of batch.messages) {
				const { type } = message.body;

				const handler = this._handlers.get(type);
				if (!handler) {
					this._logger.error('No handler found for message type', {
						type,
					});
					message.retry({
						delaySeconds: planRetryDelay(message.attempts),
					});
					continue;
				}

				// oxlint-disable-next-line no-await-in-loop -- Messages are handled one at a time, in batch order.
				const result = await this._handleMessage(handler, {
					env,
					executionCtx: ctx,
					message,
				});
				if (result.isErr()) {
					this._logger.error('Failed to process message', {
						error: result.error,
						type,
					});
					message.retry({
						delaySeconds: planRetryDelay(message.attempts),
					});
					continue;
				}

				message.ack();
			}
		};
	}

	get send(): SendMethods<H> {
		// oxlint-disable-next-line typescript/consistent-type-assertions, typescript/no-unsafe-type-assertion -- The proxy answers for every registered type, so its target stays empty.
		return new Proxy({} as SendMethods<H>, {
			get: (_, type) => async (payload?: unknown, options?: QueueSendOptions) => {
				await this._queue.send(
					{
						payload,
						type,
					},
					options,
				);
			},
		});
	}

	get batch(): BatchMethods<H> {
		// oxlint-disable-next-line typescript/consistent-type-assertions, typescript/no-unsafe-type-assertion -- The proxy answers for every registered type, so its target stays empty.
		return new Proxy({} as BatchMethods<H>, {
			get: (_, type) => async (messages: Array<BatchMessageItem<unknown>>) => {
				await this._queue.sendBatch(
					messages.map((msg) => ({
						body: {
							payload: 'payload' in msg ? msg.payload : undefined,
							type,
						},
						contentType: msg.options?.contentType,
						delaySeconds: msg.options?.delaySeconds,
					})),
				);
			},
		});
	}
}

/**
 * `attempts` counts the deliveries of the message so far, the current one included.
 */
function planRetryDelay(attempts: number): number {
	return Math.min(RETRY_DELAY_SECONDS * 2 ** (attempts - 1), MAX_RETRY_DELAY_SECONDS);
}
