import { env } from 'cloudflare:workers';
import { beforeEach, describe, it, vi } from 'vite-plus/test';

import { streamEntries } from '#/lib/entry-stream.ts';
import { buildFetch, buildStore, decodeAnswer, startApp } from '#/tests/helpers/app.ts';
import { overrideBucket } from '#/tests/helpers/bucket.ts';
import { bytesOf } from '#/tests/helpers/bytes.ts';
import { KEY, SECONDARY_KEY } from '#/tests/helpers/entries.ts';
import { resetStorage, sql } from '#/tests/helpers/storage.ts';
import { streamOf } from '#/tests/helpers/stream.ts';
import { mockGithubKeys } from '#/tests/mocks/github.mock.ts';

const UNAVAILABLE = {
	status: 503,
	text: 'Service unavailable (unavailable)',
};

async function rejectCall(): Promise<never> {
	throw new Error('Broken');
}

function replaceBody(object: R2ObjectBody, body: ReadableStream): R2ObjectBody {
	return new Proxy(object, {
		get: (target, name: keyof R2ObjectBody) =>
			name === 'body' ? body : target[name],
	});
}

function startResponse(...bodies: ReadonlyArray<ReadableStream<Uint8Array>>): {
	response: Response;
	work: Promise<unknown>;
} {
	const waitUntil = vi.fn<(work: Promise<unknown>) => void>();
	const response = streamEntries(
		bodies.map((body) => ({
			blobId: null,
			size: 4,
			value: body.getReader(),
		})),
		{
			waitUntil,
		},
	);
	return {
		response,
		work: Promise.all(waitUntil.mock.calls.flat()),
	};
}

beforeEach(async () => {
	await resetStorage();
	mockGithubKeys();
});

describe('a fetch', () => {
	it('streams large values one after the other', async ({ expect }) => {
		const send = startApp();
		const older = bytesOf('a'.repeat(1_024 * 1_024));
		const newer = bytesOf('b'.repeat(1_024 * 1_024));
		await send(
			await buildStore({
				value: older,
			}),
		);
		await send(
			await buildStore({
				value: newer,
			}),
		);

		const fetched = await send(buildFetch());
		expect(decodeAnswer(fetched)).toEqual({
			entries: [
				{
					blob_id: null,
					value: newer,
				},
				{
					blob_id: null,
					value: older,
				},
			],
			kind: 'exact',
		});
	});

	it.for<{ init: RequestInit; name: string }>([
		{
			init: {
				body: bytesOf('not CBOR'),
			},
			name: 'a body that is not CBOR',
		},
		{
			init: {
				headers: {
					'Content-Type': 'application/json',
				},
			},
			name: 'another type of content',
		},
		{
			init: {
				headers: {},
			},
			name: 'no type of content',
		},
		{
			init: {
				body: null,
			},
			name: 'no body',
		},
		{
			init: {
				headers: {
					'Content-Length': 'many',
					'Content-Type': 'application/cbor',
				},
			},
			name: 'a size that is not a number',
		},
	])('refuses $name', async ({ init }, { expect }) => {
		const answer = await startApp()(buildFetch(KEY, SECONDARY_KEY, init));
		expect(answer).toMatchObject({
			status: 400,
			text: 'Invalid request',
		});
	});

	it.for([
		{
			limits: {
				fetch: 20,
			},
			name: 'a request',
		},
		{
			limits: {
				key: 2,
			},
			name: 'a key',
		},
	])('refuses $name over its limit', async ({ limits }, { expect }) => {
		const send = startApp({
			limits,
		});
		const declared = await send(buildFetch());
		expect(declared.status).toBe(413);

		const body = await buildFetch().bytes();
		const streamed = await send(
			buildFetch(KEY, SECONDARY_KEY, {
				body: streamOf(body),
			}),
		);
		expect(streamed.status).toBe(413);
	});

	it.for([
		{
			bucket: () =>
				overrideBucket({
					get: rejectCall,
				}),
			name: 'R2 fails',
		},
		{
			bucket: () =>
				overrideBucket({
					get: async () => null,
				}),
			name: 'a value is gone',
		},
		{
			bucket: () =>
				overrideBucket({
					get: async (key: string) => {
						await env.ARTIFACTS.put(key, 'longer than it was');
						return env.ARTIFACTS.get(key);
					},
				}),
			name: 'a value has another size',
		},
	])('is unavailable when $name', async ({ bucket }, { expect }) => {
		await startApp()(await buildStore());

		const answer = await startApp({
			env: {
				ARTIFACTS: bucket(),
			},
		})(buildFetch());
		expect(answer).toMatchObject(UNAVAILABLE);
	});

	it('is unavailable when one of several values is gone', async ({ expect }) => {
		const send = startApp();
		await send(
			await buildStore({
				value: bytesOf('1'),
			}),
		);
		await send(
			await buildStore({
				value: bytesOf('2'),
			}),
		);
		const [oldest] = await sql<{ value_object: string }>(
			'SELECT g.value_object FROM entries e JOIN generations g USING (generation_id) ORDER BY e.seq',
		);
		await env.ARTIFACTS.delete(oldest?.value_object ?? '');

		const answer = await send(buildFetch());
		expect(answer).toMatchObject(UNAVAILABLE);
	});

	it('cancels the values that it opened when another one is gone', async ({
		expect,
	}) => {
		const send = startApp();
		await send(
			await buildStore({
				value: bytesOf('1'),
			}),
		);
		await send(
			await buildStore({
				value: bytesOf('2'),
			}),
		);

		const cancel = vi.fn<() => void>();
		let reads = 0;
		const answer = await startApp({
			env: {
				ARTIFACTS: overrideBucket({
					get: async (key: string) => {
						const isFirst = reads === 0;
						reads++;
						const object = await env.ARTIFACTS.get(key);
						if (!isFirst || !object) return null;

						return replaceBody(
							object,
							new ReadableStream({
								cancel,
							}),
						);
					},
				}),
			},
		})(buildFetch());
		expect(answer).toMatchObject(UNAVAILABLE);
		expect(cancel).toHaveBeenCalledOnce();
	});

	it('is unavailable when a value is over the limit', async ({ expect }) => {
		await startApp()(await buildStore());

		const answer = await startApp({
			limits: {
				value: 4,
			},
		})(buildFetch());
		expect(answer).toMatchObject(UNAVAILABLE);
	});

	it('is unavailable when R2 does not answer in time', async ({ expect }) => {
		await startApp()(await buildStore());

		const answer = await startApp({
			env: {
				ARTIFACTS: overrideBucket({
					get: async () => new Promise<never>(() => {}),
				}),
			},
			limits: {
				deadlineMs: 50,
			},
		})(buildFetch());
		expect(answer).toMatchObject(UNAVAILABLE);
	});

	it('finds a fallback without R2', async ({ expect }) => {
		await startApp()(await buildStore());

		const answer = await startApp({
			env: {
				ARTIFACTS: overrideBucket({
					get: rejectCall,
				}),
			},
		})(buildFetch(bytesOf('other')));
		expect(answer.status).toBe(200);
	});
});

describe('`streamEntries`', () => {
	it('cuts the response short when a value fails, and cancels the others', async ({
		expect,
	}) => {
		const cancel = vi.fn<() => void>();
		const { response, work } = startResponse(
			new ReadableStream({
				pull: (controller) => {
					controller.error(new Error('Broken'));
				},
			}),
			new ReadableStream({
				cancel,
			}),
		);

		await expect(response.bytes()).rejects.toThrow('Operation failed');
		await work;
		expect(cancel).toHaveBeenCalledOnce();
	});

	it('cuts the response short when a value is shorter than its size', async ({
		expect,
	}) => {
		const { response, work } = startResponse(streamOf('abc'));

		await expect(response.bytes()).rejects.toThrow(/./u);
		await work;
	});

	it('stops a pending read when the client leaves', async ({ expect }) => {
		const cancel = vi.fn<() => void>();
		const { response, work } = startResponse(
			new ReadableStream({
				cancel,
			}),
			new ReadableStream({
				cancel,
			}),
		);

		const reader = response.body?.getReader();
		await reader?.read();
		await reader?.cancel();
		await work;
		expect(cancel).toHaveBeenCalledTimes(2);
	});
});
