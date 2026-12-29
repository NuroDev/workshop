import { resetSync } from '@logtape/logtape';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { Result, TaggedError } from 'better-result';
import {
	createExecutionContext,
	createMessageBatch,
	getQueueResult,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { assert, beforeEach, describe, expectTypeOf, it, vi } from 'vite-plus/test';
import { z } from 'zod';

import { createLogger } from '#/logger.ts';
import { QueueController } from '#/queues.ts';
import type { QueueBody, QueueLogger } from '#/queues.ts';
import { CountSchema } from '#/tests/helpers.ts';

interface QueueEnv {
	CACHE: KVNamespace;
	JOBS: Queue;
}

function createBatch(...bodies: Array<QueueBody>): MessageBatch<QueueBody> {
	return createMessageBatch<QueueBody>(
		'my-queue',
		bodies.map((body, index) => ({
			attempts: 1,
			body,
			id: `msg-${index + 1}`,
			timestamp: new Date(),
		})),
	);
}

class BoomError extends TaggedError('BoomError')<{ message: string }> {}

const IdSchema = z.object({
	id: z.string(),
});

beforeEach(() => {
	vi.restoreAllMocks();
});

describe('QueueController#handler', () => {
	it('returns the controller instance for chaining', ({ expect }) => {
		const app = new QueueController('MY_QUEUE');
		expect(app.handler('noop', vi.fn())).toBe(app);
	});
});

describe('QueueController#queue', () => {
	it('invokes the matching handler and acks the message', async ({ expect }) => {
		const handler = vi.fn<() => void>();

		const app = new QueueController('MY_QUEUE').handler('pruneCache', handler);
		const batch = createBatch({
			type: 'pruneCache',
		});
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(handler).toHaveBeenCalledTimes(1);
		expect(result.explicitAcks).toEqual(['msg-1']);
		expect(result.retryMessages).toEqual([]);
	});

	it('passes the validated payload to a schema handler', async ({ expect }) => {
		const handler = vi.fn<(id: string, env: unknown) => void>();

		// `c.payload` is inferred from the zod schema, so `.id` has to typecheck.
		const app = new QueueController('MY_QUEUE').handler('sendEmail', IdSchema, (c) =>
			handler(c.payload.id, c.env),
		);
		const batch = createBatch({
			payload: {
				id: 'abc',
			},
			type: 'sendEmail',
		});
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(handler).toHaveBeenCalledWith('abc', env);
		expect(result.explicitAcks).toEqual(['msg-1']);
	});

	it('retries without invoking the handler when validation fails', async ({
		expect,
	}) => {
		const handler = vi.fn<() => void>();
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		const app = new QueueController('MY_QUEUE').handler(
			'sendEmail',
			IdSchema,
			handler,
		);
		const batch = createBatch({
			payload: {
				id: 1,
			},
			type: 'sendEmail',
		});
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(handler).not.toHaveBeenCalled();
		expect(result.explicitAcks).toEqual([]);
		expect(result.retryMessages).toEqual([
			{
				msgId: 'msg-1',
			},
		]);
		expect(errorSpy).toHaveBeenCalledTimes(1);
		expect(errorSpy).toHaveBeenCalledWith('Failed to process message', {
			error: expect.objectContaining({
				_tag: 'PayloadValidationError',
			}),
			type: 'sendEmail',
		});
	});

	it('retries when the handler throws', async ({ expect }) => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		const app = new QueueController('MY_QUEUE').handler('pruneCache', () => {
			throw new Error('boom');
		});
		const batch = createBatch({
			type: 'pruneCache',
		});
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(result.explicitAcks).toEqual([]);
		expect(result.retryMessages).toEqual([
			{
				msgId: 'msg-1',
			},
		]);
		expect(errorSpy).toHaveBeenCalledWith('Failed to process message', {
			error: expect.objectContaining({
				_tag: 'UnhandledException',
				cause: new Error('boom'),
			}),
			type: 'pruneCache',
		});
	});

	it.for([
		{
			attempts: 1,
			delaySeconds: 30,
		},
		{
			attempts: 2,
			delaySeconds: 60,
		},
		{
			attempts: 5,
			delaySeconds: 480,
		},
		{
			attempts: 6,
			delaySeconds: 900,
		},
		{
			attempts: 20,
			delaySeconds: 900,
		},
	])(
		'retries attempt $attempts after $delaySeconds seconds',
		async ({ attempts, delaySeconds }, { expect }) => {
			vi.spyOn(console, 'error').mockImplementation(() => {});

			const app = new QueueController('MY_QUEUE');
			const batch = createMessageBatch<QueueBody>('my-queue', [
				{
					attempts,
					body: {
						type: 'nope',
					},
					id: 'msg-1',
					timestamp: new Date(),
				},
			]);
			const [message] = batch.messages;
			assert(message, 'The batch holds one message');

			// `getQueueResult` reports retried ids without their retry options.
			const retry = vi.spyOn(message, 'retry');

			await app.queue(batch, env, createExecutionContext());

			expect(retry).toHaveBeenCalledWith({
				delaySeconds,
			});
		},
	);

	it('retries when the handler returns an `Err`', async ({ expect }) => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		const app = new QueueController('MY_QUEUE')
			.handler('pruneCache', () =>
				Result.err(
					new BoomError({
						message: 'boom',
					}),
				),
			)
			.handler('sendEmail', async () => Result.ok());
		const batch = createBatch(
			{
				type: 'pruneCache',
			},
			{
				type: 'sendEmail',
			},
		);
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(result.explicitAcks).toEqual(['msg-2']);
		expect(result.retryMessages).toEqual([
			{
				msgId: 'msg-1',
			},
		]);
		expect(errorSpy).toHaveBeenCalledExactlyOnceWith('Failed to process message', {
			error: expect.objectContaining({
				_tag: 'BoomError',
			}),
			type: 'pruneCache',
		});
	});

	it('handles messages without a binding', async ({ expect }) => {
		const handler = vi.fn<() => void>();

		const app = new QueueController(null).handler('pruneCache', handler);
		const batch = createBatch({
			type: 'pruneCache',
		});
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(handler).toHaveBeenCalledTimes(1);
		expect(result.explicitAcks).toEqual(['msg-1']);
	});

	it('retries unknown message types', async ({ expect }) => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		const app = new QueueController('MY_QUEUE');
		const batch = createBatch({
			type: 'nope',
		});
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(result.retryMessages).toEqual([
			{
				msgId: 'msg-1',
			},
		]);
		expect(errorSpy).toHaveBeenCalledExactlyOnceWith(
			'No handler found for message type',
			{
				type: 'nope',
			},
		);
	});

	it('reports retried messages to the `logger` option instead of `console`', async ({
		expect,
	}) => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const logger = {
			error: vi.fn<QueueLogger['error']>(),
		};

		const app = new QueueController('MY_QUEUE', {
			logger,
		});
		await app.queue(
			createBatch({
				type: 'nope',
			}),
			env,
			createExecutionContext(),
		);

		expect(logger.error).toHaveBeenCalledExactlyOnceWith(
			'No handler found for message type',
			{
				type: 'nope',
			},
		);
		expect(errorSpy).not.toHaveBeenCalled();
	});

	it('logs through a logger from `createLogger`', async ({
		expect,
		onTestFinished,
	}) => {
		onTestFinished(resetSync);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const logger = createLogger({
			category: 'app',
			loggers: {
				queue: {},
			},
		});

		const app = new QueueController('MY_QUEUE', {
			logger: logger.queue,
		});
		await app.queue(
			createBatch({
				type: 'nope',
			}),
			env,
			createExecutionContext(),
		);

		expect(errorSpy).toHaveBeenCalledExactlyOnceWith({
			category: 'app.queue',
			message: 'No handler found for message type',
			type: 'nope',
		});
	});

	it('handles every message in the batch, acking & retrying independently', async ({
		expect,
	}) => {
		const handler = vi.fn<() => void>();
		vi.spyOn(console, 'error').mockImplementation(() => {});

		const app = new QueueController('MY_QUEUE')
			.handler('pruneCache', handler)
			.handler('sendEmail', IdSchema, handler);
		const batch = createBatch(
			{
				type: 'pruneCache',
			},
			{
				payload: {},
				type: 'sendEmail',
			},
			{
				type: 'nope',
			},
		);
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(handler).toHaveBeenCalledTimes(1);
		expect(result.explicitAcks).toEqual(['msg-1']);
		expect(result.retryMessages).toEqual([
			{
				msgId: 'msg-2',
			},
			{
				msgId: 'msg-3',
			},
		]);
	});

	it('awaits asynchronous validation', async ({ expect }) => {
		const handler = vi.fn<() => void>();

		const AsyncSchema: StandardSchemaV1<{ id: string }> = {
			'~standard': {
				types: undefined,
				validate: async (value) => IdSchema['~standard'].validate(value),
				vendor: 'test',
				version: 1,
			},
		};
		const app = new QueueController('MY_QUEUE').handler(
			'sendEmail',
			AsyncSchema,
			handler,
		);
		const batch = createBatch({
			payload: {
				id: 'abc',
			},
			type: 'sendEmail',
		});
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(handler).toHaveBeenCalledWith(
			expect.objectContaining({
				payload: {
					id: 'abc',
				},
			}),
		);
		expect(result.explicitAcks).toEqual(['msg-1']);
	});
});

describe('QueueController#send', () => {
	it('rejects without a binding', async ({ expect }) => {
		const app = new QueueController(null).handler('pruneCache', vi.fn());

		await expect(app.send.pruneCache()).rejects.toThrow('no queue binding');
	});

	it('sends an undefined payload for a handler registered without a schema', async ({
		expect,
	}) => {
		const send = vi.spyOn(env.MY_QUEUE, 'send');

		const app = new QueueController('MY_QUEUE').handler('pruneCache', vi.fn());

		await app.send.pruneCache();

		expect(send).toHaveBeenCalledWith(
			{
				payload: undefined,
				type: 'pruneCache',
			},
			undefined,
		);
	});

	it('sends the payload under the handler type & forwards the send options', async ({
		expect,
	}) => {
		const send = vi.spyOn(env.MY_QUEUE, 'send');

		const app = new QueueController('MY_QUEUE').handler(
			'sendEmail',
			IdSchema,
			vi.fn(),
		);

		await app.send.sendEmail(
			{
				id: 'abc',
			},
			{
				delaySeconds: 60,
			},
		);

		expect(send).toHaveBeenCalledWith(
			{
				payload: {
					id: 'abc',
				},
				type: 'sendEmail',
			},
			{
				delaySeconds: 60,
			},
		);
	});
});

describe('QueueController#batch', () => {
	it('sends an `undefined` payload for items of a handler registered without a schema', async ({
		expect,
	}) => {
		const sendBatch = vi.spyOn(env.MY_QUEUE, 'sendBatch');

		const app = new QueueController('MY_QUEUE').handler('pruneCache', vi.fn());

		await app.batch.pruneCache([{}]);

		expect(sendBatch).toHaveBeenCalledWith([
			{
				body: {
					payload: undefined,
					type: 'pruneCache',
				},
			},
		]);
	});

	it('sends an `undefined` payload for items of a type that has no payload', async ({
		expect,
	}) => {
		const sendBatch = vi.spyOn(env.MY_QUEUE, 'sendBatch');

		const app = new QueueController('MY_QUEUE').handler(
			'pruneCache',
			z.undefined(),
			vi.fn(),
		);

		await app.batch.pruneCache([
			{},
			{
				options: {
					delaySeconds: 60,
				},
			},
		]);

		expect(sendBatch).toHaveBeenCalledWith([
			{
				body: {
					payload: undefined,
					type: 'pruneCache',
				},
			},
			{
				body: {
					payload: undefined,
					type: 'pruneCache',
				},
				delaySeconds: 60,
			},
		]);
	});

	it('maps each item to a message body & spreads its own options', async ({
		expect,
	}) => {
		const sendBatch = vi.spyOn(env.MY_QUEUE, 'sendBatch');

		const app = new QueueController('MY_QUEUE').handler(
			'sendEmail',
			IdSchema,
			vi.fn(),
		);

		await app.batch.sendEmail([
			{
				payload: {
					id: 'a',
				},
			},
			{
				options: {
					delaySeconds: 60,
				},
				payload: {
					id: 'b',
				},
			},
		]);

		expect(sendBatch).toHaveBeenCalledWith([
			{
				body: {
					payload: {
						id: 'a',
					},
					type: 'sendEmail',
				},
			},
			{
				body: {
					payload: {
						id: 'b',
					},
					type: 'sendEmail',
				},
				delaySeconds: 60,
			},
		]);
	});
});

describe('QueueController types', () => {
	it('bind only to a queue of the env', () => {
		expectTypeOf(QueueController<QueueEnv>).toBeConstructibleWith('JOBS');
		// @ts-expect-error -- `CACHE` is a KV namespace, not a queue.
		expectTypeOf(QueueController<QueueEnv>).toBeConstructibleWith('CACHE');
		// @ts-expect-error -- `MISSING` is not a binding of the env.
		expectTypeOf(QueueController<QueueEnv>).toBeConstructibleWith('MISSING');
	});

	it('default the env to `Cloudflare.Env`', () => {
		new QueueController('MY_QUEUE').handler('pruneCache', (c) => {
			expectTypeOf(c.env).toEqualTypeOf<Cloudflare.Env>();
		});
	});

	it('give a handler without a schema no payload', () => {
		new QueueController<QueueEnv>('JOBS').handler('pruneCache', (c) => {
			expectTypeOf(c.env).toEqualTypeOf<QueueEnv>();
			expectTypeOf(c).not.toHaveProperty('payload');
		});
	});

	it('type the payload of a schema handler as the schema output', () => {
		new QueueController('MY_QUEUE').handler('count', CountSchema, (c) => {
			expectTypeOf(c.payload).toEqualTypeOf<{ count: number }>();
		});
	});

	it('accumulate the message types of every handler', () => {
		const app = new QueueController('MY_QUEUE')
			.handler('pruneCache', vi.fn())
			.handler('sendEmail', IdSchema, vi.fn())
			.handler('count', CountSchema, vi.fn());

		expectTypeOf<keyof typeof app.send>().toEqualTypeOf<
			'count' | 'pruneCache' | 'sendEmail'
		>();
		expectTypeOf<keyof typeof app.batch>().toEqualTypeOf<
			'count' | 'pruneCache' | 'sendEmail'
		>();
	});

	it('type `send` per message type', () => {
		const { send } = new QueueController('MY_QUEUE')
			.handler('pruneCache', vi.fn())
			.handler('sendEmail', IdSchema, vi.fn());

		expectTypeOf(send.pruneCache).toBeCallableWith();
		// @ts-expect-error -- `pruneCache` has no schema, so it takes no payload.
		expectTypeOf(send.pruneCache).toBeCallableWith({
			id: 'a',
		});
		expectTypeOf(send.sendEmail).toBeCallableWith({
			id: 'a',
		});
		expectTypeOf(send.sendEmail).toBeCallableWith(
			{
				id: 'a',
			},
			{
				delaySeconds: 60,
			},
		);
		expectTypeOf(send.sendEmail).toBeCallableWith({
			// @ts-expect-error -- The payload must match the schema.
			id: 1,
		});
		// @ts-expect-error -- `sendEmail` has a schema, so it needs a payload.
		expectTypeOf(send.sendEmail).toBeCallableWith();
	});

	it('type `batch` items per message type', () => {
		const { batch } = new QueueController('MY_QUEUE')
			.handler('pruneCache', vi.fn())
			.handler('sendEmail', IdSchema, vi.fn());

		expectTypeOf(batch.pruneCache).toBeCallableWith([
			{},
			{
				options: {},
			},
		]);
		expectTypeOf(batch.pruneCache).toBeCallableWith([
			{
				// @ts-expect-error -- `pruneCache` has no schema, so its items take no payload.
				payload: {
					id: 'a',
				},
			},
		]);
		expectTypeOf(batch.sendEmail).toBeCallableWith([
			{
				payload: {
					id: 'a',
				},
			},
			{
				options: {
					delaySeconds: 60,
				},
				payload: {
					id: 'b',
				},
			},
		]);
		expectTypeOf(batch.sendEmail).toBeCallableWith([
			{
				payload: {
					// @ts-expect-error -- The payload must match the schema.
					id: 1,
				},
			},
		]);
		// @ts-expect-error -- `sendEmail` has a schema, so its items need a payload.
		expectTypeOf(batch.sendEmail).toBeCallableWith([{}]);
	});

	it('export a queue handler for `QueueBody` messages', () => {
		const app = new QueueController('MY_QUEUE');

		expectTypeOf({
			queue: app.queue,
		}).toExtend<ExportedHandler<Cloudflare.Env, QueueBody>>();
	});
});
