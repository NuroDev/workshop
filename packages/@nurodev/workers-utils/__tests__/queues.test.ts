import type { StandardSchemaV1 } from '@standard-schema/spec';
import {
	createExecutionContext,
	createMessageBatch,
	getQueueResult,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { assert, beforeEach, describe, it, vi } from 'vite-plus/test';
import { z } from 'zod';

import { QueueController } from '#/queues.ts';
import type { QueueBody } from '#/queues.ts';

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
		const batch = createBatch({ type: 'pruneCache' });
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
		expect(result.retryMessages).toEqual([{ msgId: 'msg-1' }]);
		expect(errorSpy).toHaveBeenCalledTimes(1);
	});

	it('retries when the handler throws', async ({ expect }) => {
		vi.spyOn(console, 'error').mockImplementation(() => {});

		const app = new QueueController('MY_QUEUE').handler('pruneCache', () => {
			throw new Error('boom');
		});
		const batch = createBatch({ type: 'pruneCache' });
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(result.explicitAcks).toEqual([]);
		expect(result.retryMessages).toEqual([{ msgId: 'msg-1' }]);
	});

	it('retries with a 30 second delay', async ({ expect }) => {
		vi.spyOn(console, 'error').mockImplementation(() => {});

		const app = new QueueController('MY_QUEUE');
		const batch = createBatch({ type: 'nope' });
		const [message] = batch.messages;
		assert(message, 'The batch holds one message');

		// `getQueueResult` reports retried ids without their retry options.
		const retry = vi.spyOn(message, 'retry');

		await app.queue(batch, env, createExecutionContext());

		expect(retry).toHaveBeenCalledWith({ delaySeconds: 30 });
	});

	it('retries unknown message types', async ({ expect }) => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		const app = new QueueController('MY_QUEUE');
		const batch = createBatch({ type: 'nope' });
		const ctx = createExecutionContext();

		await app.queue(batch, env, ctx);
		const result = await getQueueResult(batch, ctx);

		expect(result.retryMessages).toEqual([{ msgId: 'msg-1' }]);
		expect(errorSpy.mock.calls[0]?.[0]).toContain('nope');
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
