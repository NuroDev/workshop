import { env } from 'cloudflare:workers';
import pLimit from 'p-limit';

import type { z } from 'zod';

export type QueueBody = {
	payload?: unknown;
	type: string;
};

type KeysOfType<T, V> = {
	[K in keyof T]: T[K] extends V ? K : never;
}[keyof T];

type BaseQueueContext<E> = {
	env: E;
	executionCtx: ExecutionContext;
	message: Message<QueueBody>;
};

type QueueContext<E, P = never> = [P] extends [never]
	? BaseQueueContext<E>
	: [P] extends [undefined]
		? BaseQueueContext<E>
		: BaseQueueContext<E> & { payload: P };

type EmptyQueueHandler<E> = (context: QueueContext<E>) => void | Promise<void>;

type ZodQueueHandler<E, S extends z.ZodType> = (
	context: QueueContext<E, z.infer<S>>,
) => void | Promise<void>;

type PayloadQueueHandler<E, P> = (context: QueueContext<E, P>) => void | Promise<void>;

type SendMethods<H extends Record<string, unknown>> = {
	[K in keyof H]: H[K] extends void
		? () => Promise<void>
		: H[K] extends undefined
			? () => Promise<void>
			: (payload: H[K], options?: QueueSendOptions) => Promise<void>;
};

export type QueueControllerOptions = {
	/**
	 * Maximum number of messages to process concurrently within a batch
	 *
	 * @default 3
	 */
	concurrency?: number;

	/**
	 * Default delay in seconds before retrying a failed message
	 *
	 * @default 30
	 */
	retryDelaySeconds?: number;
};

// biome-ignore lint/complexity/noBannedTypes: We require an empty object type here
export class QueueController<E = Env, H extends Record<string, unknown> = {}> {
	private _binding: KeysOfType<E, Queue>;
	private _concurrency: number;
	private _handlers = new Map<
		string,
		| EmptyQueueHandler<E>
		| ZodQueueHandler<E, z.ZodType>
		| PayloadQueueHandler<E, unknown>
	>();
	private _retryDelay: number;
	private _schemas = new Map<string, z.ZodType>();

	constructor(
		binding: NoInfer<KeysOfType<E, Queue>>,
		options: QueueControllerOptions = {},
	) {
		this._binding = binding;
		this._concurrency = options.concurrency ?? 3;
		this._retryDelay = options.retryDelaySeconds ?? 30;
	}

	handler<T extends string>(
		type: T,
		handler: EmptyQueueHandler<E>,
	): QueueController<E, H & Record<T, void>>;

	handler<T extends string, S extends z.ZodType>(
		type: T,
		schema: S,
		handler: ZodQueueHandler<E, S>,
	): QueueController<E, H & Record<T, z.infer<S>>>;

	handler<T extends string, S extends z.ZodType>(
		type: T,
		schemaOrHandler: S | EmptyQueueHandler<E> | PayloadQueueHandler<E, unknown>,
		maybeHandler?: ZodQueueHandler<E, S> | EmptyQueueHandler<E>,
	): QueueController<E, H & Record<T, S extends z.ZodType ? z.infer<S> : void>> {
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

	get process(): ExportedHandlerQueueHandler<E, QueueBody> {
		return async (batch, env, ctx): Promise<void> => {
			const limit = pLimit(this._concurrency);

			await Promise.all(
				batch.messages.map(
					(message): Promise<void> =>
						limit(async (): Promise<void> => {
							const { type, payload } = message.body;

							const handler = this._handlers.get(type);
							if (!handler) {
								console.error(
									`No handler found for message type: ${type}`,
								);
								message.retry({ delaySeconds: this._retryDelay });
								return;
							}

							try {
								const schema = this._schemas.get(type);
								const validatedPayload = schema
									? schema.parse(payload)
									: payload;

								await handler({
									env,
									executionCtx: ctx,
									message,
									payload: validatedPayload,
								});

								message.ack();
							} catch (error) {
								console.error(
									`Error processing message type ${type}:`,
									error,
								);
								message.retry({ delaySeconds: this._retryDelay });
							}
						}),
				),
			);
		};
	}

	get send(): SendMethods<H> {
		return new Proxy({} as SendMethods<H>, {
			get: (_, type) => async (payload?: unknown, options?: QueueSendOptions) => {
				const binding = env[this._binding as keyof Env] as unknown as Queue;
				await binding.send({ type, payload }, options);
			},
		});
	}
}
