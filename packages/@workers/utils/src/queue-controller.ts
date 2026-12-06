import type { StandardSchemaV1 } from '@standard-schema/spec';
import { env as workerEnv } from 'cloudflare:workers';

export interface QueueBody {
	payload?: unknown;
	type: string;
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

type EmptyQueueHandler<E> = (context: QueueContext<E>) => void | Promise<void>;

type SchemaQueueHandler<E, S extends StandardSchemaV1> = (
	context: QueueContext<E, StandardSchemaV1.InferOutput<S>>,
) => void | Promise<void>;

type PayloadQueueHandler<E, P> = (context: QueueContext<E, P>) => void | Promise<void>;

type SendMethods<H extends Record<string, unknown>> = {
	[K in keyof H]: H[K] extends void
		? () => Promise<void>
		: H[K] extends undefined
			? () => Promise<void>
			: (payload: H[K], options?: QueueSendOptions) => Promise<void>;
};

type BatchMessageItem<T> = T extends undefined
	? { options?: QueueSendOptions }
	: { payload: T; options?: QueueSendOptions };

type BatchMethods<H extends Record<string, unknown>> = {
	[K in keyof H]: (messages: Array<BatchMessageItem<H[K]>>) => Promise<void>;
};

/**
 * Controller for producing and consuming typed Cloudflare Queue messages.
 *
 * Handlers are registered against a message `type` string, optionally with a
 * [Standard Schema](https://standardschema.dev) validator for the payload. The
 * registered types are tracked in the instance type, so `send` and `batch`
 * expose one type-safe method per registered message type.
 *
 * Messages are acked once their handler resolves, and retried after 30 seconds
 * if the handler throws, the payload fails validation, or no handler is registered
 * for the message type.
 *
 * @template E - The environment bindings type (defaults to `Cloudflare.Env`)
 * @template H - Map of registered message types to their payloads (inferred)
 *
 * @example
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
 * @example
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
 */
export class QueueController<
	E = Cloudflare.Env,
	// oxlint-disable-next-line typescript/no-empty-object-type -- A new controller has no handlers.
	H extends Record<string, unknown> = {},
> {
	private _binding: KeysOfType<E, Queue>;
	private _handlers = new Map<
		string,
		| EmptyQueueHandler<E>
		| SchemaQueueHandler<E, StandardSchemaV1>
		| PayloadQueueHandler<E, unknown>
	>();
	private _schemas = new Map<string, StandardSchemaV1>();

	constructor(binding: NoInfer<KeysOfType<E, Queue>>) {
		this._binding = binding;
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
		schemaOrHandler: S | EmptyQueueHandler<E> | PayloadQueueHandler<E, unknown>,
		maybeHandler?: SchemaQueueHandler<E, S> | EmptyQueueHandler<E>,
	): QueueController<
		E,
		H & Record<T, S extends StandardSchemaV1 ? StandardSchemaV1.InferOutput<S> : void>
	> {
		if (maybeHandler) {
			this._schemas.set(type, schemaOrHandler as S);
			this._handlers.set(type, maybeHandler);
			return this;
		}

		this._handlers.set(
			type,
			schemaOrHandler as EmptyQueueHandler<E> | PayloadQueueHandler<E, unknown>,
		);

		return this;
	}

	get queue(): ExportedHandlerQueueHandler<E, QueueBody> {
		return async (batch, env, ctx) => {
			for (const message of batch.messages) {
				const { type, payload } = message.body;

				const handler = this._handlers.get(type);
				if (!handler) {
					console.error(`No handler found for message type: ${type}`);
					message.retry({ delaySeconds: 30 });
					continue;
				}

				try {
					const schema = this._schemas.get(type);

					let validatedPayload = payload;
					if (schema) {
						const result = await schema['~standard'].validate(payload);
						if (result.issues)
							throw new Error(
								`Invalid payload: ${result.issues.map((issue) => issue.message).join(', ')}`,
							);

						validatedPayload = result.value;
					}

					await handler({
						env,
						executionCtx: ctx,
						message,
						payload: validatedPayload,
					});
					message.ack();
				} catch (error) {
					console.error(`Error processing message type ${type}:`, error);
					message.retry({ delaySeconds: 30 });
				}
			}
		};
	}

	get send(): SendMethods<H> {
		return new Proxy({} as SendMethods<H>, {
			get: (_, type) => async (payload?: unknown, options?: QueueSendOptions) => {
				const binding = workerEnv[
					this._binding as keyof Cloudflare.Env
				] as unknown as Queue;
				await binding.send({ payload, type }, options);
			},
		});
	}

	get batch(): BatchMethods<H> {
		return new Proxy({} as BatchMethods<H>, {
			get: (_, type) => async (messages: Array<BatchMessageItem<unknown>>) => {
				const binding = workerEnv[
					this._binding as keyof Cloudflare.Env
				] as unknown as Queue;
				await binding.sendBatch(
					messages.map((msg) => ({
						body: {
							payload: 'payload' in msg ? msg.payload : undefined,
							type,
						},
						...msg.options,
					})),
				);
			},
		});
	}
}
