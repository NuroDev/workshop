import { setTimeout as sleep } from 'node:timers/promises';

import { env } from 'cloudflare:workers';
import { HttpResponse } from 'msw/http';
import { beforeEach, describe, it } from 'vite-plus/test';

import { Admission } from '#/lib/admission.ts';
import { cleanup } from '#/lib/cleanup.ts';
import type { ErrorCode } from '#/lib/errors.ts';
import { PART_SIZE } from '#/lib/limits.ts';
import type { Limits } from '#/lib/limits.ts';
import {
	buildFetch,
	buildRequest,
	buildStore,
	decodeAnswer,
	ENDPOINT,
	getBlobId,
	startApp,
} from '#/tests/helpers/app.ts';
import type { Answer, StoreOptions } from '#/tests/helpers/app.ts';
import { overrideBucket } from '#/tests/helpers/bucket.ts';
import { bytesOf } from '#/tests/helpers/bytes.ts';
import { PUBLIC_KEY, signToken } from '#/tests/helpers/github-token.ts';
import { listObjects, resetStorage, sql } from '#/tests/helpers/storage.ts';
import { streamOf } from '#/tests/helpers/stream.ts';
import { mockGithubKeys } from '#/tests/mocks/github.mock.ts';

const LARGE_BLOB = crypto.getRandomValues(new Uint8Array(64)).toHex();

function buildLargeBlob(): Uint8Array {
	const pattern = bytesOf(LARGE_BLOB);
	return new Uint8Array(2 * PART_SIZE + 7).map(
		(_, index) => (pattern[index % pattern.length] ?? 0) ^ (index >> 16),
	);
}

function unavailable(code: ErrorCode): Partial<Answer> {
	return {
		status: 503,
		text: `Service unavailable (${code})`,
	};
}

async function streamStore(
	chunks: ReadonlyArray<string | Uint8Array> | null,
	options: StoreOptions = {},
): Promise<Request> {
	const request = await buildStore(options);
	const headers = new Headers(request.headers);
	headers.delete('Content-Length');
	const body = chunks ? streamOf(...chunks) : streamOf(await request.bytes());
	return new Request(request.url, {
		body,
		headers,
		method: 'POST',
	});
}

function overrideMultipart(overrides: Partial<R2MultipartUpload>): R2Bucket {
	return overrideBucket({
		createMultipartUpload: async (key) => {
			const upload = await env.ARTIFACTS.createMultipartUpload(key);
			return Object.assign(upload, overrides);
		},
	});
}

async function rejectCall(): Promise<never> {
	throw new Error('Broken');
}

beforeEach(async () => {
	await resetStorage();
	mockGithubKeys();
});

describe('a store', () => {
	it.for([
		{
			build: buildStore,
			name: 'with a declared size',
		},
		{
			build: async (options: StoreOptions) => streamStore(null, options),
			name: 'without a declared size',
		},
	])('keeps the bytes of a large blob, $name', async ({ build }, { expect }) => {
		const send = startApp();
		const blob = buildLargeBlob();
		const stored = await send(
			await build({
				blob,
			}),
		);

		const read = await send(buildRequest(`${ENDPOINT}/blob/${getBlobId(stored)}`));
		expect(read.body.length).toBe(blob.length);
		expect(crypto.subtle.timingSafeEqual(read.body, blob)).toBe(true);

		const generations = await sql(
			'SELECT charged_bytes, state, upload_id FROM generations',
		);
		expect(generations).toEqual([
			{
				charged_bytes: blob.length + 5,
				state: 'ready',
				upload_id: null,
			},
		]);
	});

	it('uploads a blob of exactly one part at once', async ({ expect }) => {
		const send = startApp({
			env: {
				ARTIFACTS: overrideBucket({
					createMultipartUpload: rejectCall,
				}),
			},
		});

		const stored = await send(
			await buildStore({
				blob: new Uint8Array(PART_SIZE),
			}),
		);
		expect(stored.status).toBe(200);
	});

	it.for([
		{
			limits: {
				store: 300,
			},
			name: 'the request',
			options: {
				value: new Uint8Array(300),
			},
		},
		{
			limits: {
				metadata: 40,
			},
			name: 'the metadata',
			options: {
				value: new Uint8Array(40),
			},
		},
		{
			limits: {
				key: 9,
			},
			name: 'a key',
			options: {
				key: new Uint8Array(10),
			},
		},
		{
			limits: {
				key: 9,
			},
			name: 'a secondary key',
			options: {
				secondaryKey: new Uint8Array(10),
			},
		},
		{
			limits: {
				value: 9,
			},
			name: 'the value',
			options: {
				value: new Uint8Array(10),
			},
		},
		{
			limits: {
				blob: 9,
			},
			name: 'the blob',
			options: {
				blob: new Uint8Array(10),
			},
		},
		{
			limits: {
				headers: 40,
			},
			name: 'the headers of a part',
			options: {},
		},
	] as const satisfies ReadonlyArray<{
		limits: Partial<Limits>;
		name: string;
		options: StoreOptions;
	}>)(
		'publishes nothing when $name is over its limit',
		async ({ limits, options }, { expect }) => {
			const send = startApp({
				limits,
			});
			const tooLarge = {
				status: 413,
				text: 'Request too large',
			};

			const declared = await send(await buildStore(options));
			expect(declared).toMatchObject(tooLarge);

			const streamed = await send(await streamStore(null, options));
			expect(streamed).toMatchObject(tooLarge);

			const entries = await sql('SELECT * FROM entries');
			expect(entries).toEqual([]);
		},
	);

	it.for([
		{
			change: (headers: Headers) => headers.delete('Content-Type'),
			name: 'no type of content',
		},
		{
			change: (headers: Headers) => headers.set('Content-Length', 'many'),
			name: 'a size that is not a number',
		},
		{
			change: (headers: Headers) => headers.set('Content-Length', '9999'),
			name: 'a body shorter than its declared size',
		},
	])('refuses a request with $name', async ({ change }, { expect }) => {
		const request = await streamStore(null);
		change(request.headers);

		const answer = await startApp()(request);
		expect(answer).toMatchObject({
			status: 400,
			text: 'Invalid request',
		});

		const entries = await sql('SELECT * FROM entries');
		expect(entries).toEqual([]);
	});

	it('refuses a request without a body', async ({ expect }) => {
		const { headers, url } = await buildStore();
		const answer = await startApp()(
			new Request(url, {
				headers: Object.fromEntries(
					[...headers].filter(([name]) => name !== 'content-length'),
				),
				method: 'POST',
			}),
		);
		expect(answer.status).toBe(400);
	});

	it('reserves its declared size, or else the most that a store may hold', async ({
		expect,
	}) => {
		const send = startApp({
			env: {
				ARTIFACTS: overrideBucket({
					put: rejectCall,
				}),
			},
			limits: {
				store: 5_000,
			},
		});
		const declared = await buildStore();
		const size = Number(declared.headers.get('Content-Length'));
		await send(declared);
		await send(await streamStore(null));

		const generations = await sql(
			'SELECT charged_bytes FROM generations ORDER BY charged_bytes',
		);
		expect(generations).toEqual([
			{
				charged_bytes: size,
			},
			{
				charged_bytes: 5_000,
			},
		]);
	});

	it.for([
		{
			bucket: () =>
				overrideBucket({
					put: rejectCall,
				}),
			name: 'a write fails',
		},
		{
			bucket: () =>
				overrideBucket({
					createMultipartUpload: rejectCall,
				}),
			name: 'a multipart upload does not start',
		},
		{
			bucket: () =>
				overrideMultipart({
					uploadPart: rejectCall,
				}),
			name: 'a part fails',
		},
		{
			bucket: () =>
				overrideMultipart({
					complete: rejectCall,
				}),
			name: 'a multipart upload does not complete',
		},
	])('gives up when $name, and keeps older entries', async ({ bucket }, { expect }) => {
		const old = await startApp()(
			await buildStore({
				value: bytesOf('old'),
			}),
		);
		expect(old.status).toBe(200);

		const failed = await startApp({
			env: {
				ARTIFACTS: bucket(),
			},
		})(
			await buildStore({
				blob: buildLargeBlob(),
				isBlobFirst: true,
			}),
		);
		expect(failed).toMatchObject({
			status: 500,
			text: 'Operation failed',
		});

		const fetched = await startApp()(buildFetch());
		expect(decodeAnswer(fetched)).toMatchObject({
			entries: [
				{
					value: bytesOf('old'),
				},
			],
		});

		await sql('UPDATE generations SET gc_after = gc_after - 10 * 60 - 1');
		await cleanup(env);
		const generations = await sql('SELECT state FROM generations');
		expect(generations).toEqual([
			{
				state: 'ready',
			},
		]);

		const objects = await listObjects();
		expect(objects).toHaveLength(1);
	});

	it('aborts a multipart upload that it cannot record', async ({ expect }) => {
		let aborts = 0;
		const send = startApp({
			env: {
				ARTIFACTS: overrideBucket({
					createMultipartUpload: async (key) => {
						const upload = await env.ARTIFACTS.createMultipartUpload(key);
						await sql('UPDATE generations SET lease_until = 0');
						const abort = upload.abort.bind(upload);
						return Object.assign(upload, {
							abort: async () => {
								aborts++;
								await abort();
							},
						});
					},
				}),
			},
		});

		const answer = await send(
			await buildStore({
				blob: buildLargeBlob(),
			}),
		);
		expect(answer).toMatchObject(unavailable('unavailable'));
		expect(aborts).toBe(1);
	});

	it.for([
		{
			name: 'the policy changes',
			statement: `UPDATE scopes SET branch = 'refs/heads/next'`,
		},
		{
			name: 'writes are turned off',
			statement: 'UPDATE scopes SET writes_enabled = 0',
		},
		{
			name: 'its token expires',
			statement: 'UPDATE generations SET token_exp = unixepoch()',
		},
	])('publishes nothing when $name meanwhile', async ({ statement }, { expect }) => {
		const send = startApp({
			env: {
				ARTIFACTS: overrideBucket({
					put: async (key: string, value: ArrayBufferView) => {
						await sql(statement);
						const object = await env.ARTIFACTS.put(key, value);
						if (!object) throw new Error('Expected an object');

						return object;
					},
				}),
			},
		});

		const answer = await send(await buildStore());
		expect(answer).toMatchObject(unavailable('publication_guard'));
		expect(answer.headers.get('Retry-After')).toBe('60');

		const fetched = await startApp()(buildFetch());
		expect(fetched.status).toBe(404);
	});

	it('is unavailable when the namespace is full', async ({ expect }) => {
		await sql('UPDATE scopes SET byte_limit = 1');

		const answer = await startApp()(await buildStore());
		expect(answer).toMatchObject(unavailable('unavailable'));
	});

	it('answers even when it cannot give up its reservation', async ({ expect }) => {
		const send = startApp({
			env: {
				ARTIFACTS: overrideBucket({
					put: async () => {
						await sql('ALTER TABLE generations RENAME TO gone');
						return rejectCall();
					},
				}),
			},
		});

		const answer = await send(await buildStore());
		expect(answer.status).toBe(500);
	});

	it.for([
		{
			interrupt: () => ({
				limits: {
					deadlineMs: 50,
				},
				signal: undefined,
			}),
			name: 'its time runs out',
		},
		{
			interrupt: () => ({
				limits: {},
				signal: AbortSignal.timeout(50),
			}),
			name: 'its client disconnects',
		},
	])('stops and frees its slot when $name', async ({ interrupt }, { expect }) => {
		const { limits, signal } = interrupt();
		const send = startApp({
			admission: new Admission({
				store: {
					slots: 1,
					waitMs: 0,
				},
			}),
			limits,
		});
		const { headers, url } = await buildStore();
		const endlessBody = new ReadableStream();
		const stuck = new Request(url, {
			body: endlessBody,
			headers,
			method: 'POST',
			signal,
		});

		const second = await buildStore();
		const [interrupted, refused] = await Promise.all([send(stuck), send(second)]);
		expect(interrupted).toMatchObject(unavailable('deadline'));
		expect(refused).toMatchObject(unavailable('concurrency_limit'));

		const leases = await sql(
			'SELECT lease_until <= unixepoch() AS is_over FROM generations',
		);
		expect(leases).toEqual([
			{
				is_over: 1,
			},
		]);

		const next = await send(await buildStore());
		expect(next.status).toBe(200);
	});

	it('finishes loading the keys of GitHub after its client disconnects', async ({
		expect,
	}) => {
		let isLoaded = false;
		mockGithubKeys(async () => {
			await sleep(100);
			isLoaded = true;
			return HttpResponse.json({
				keys: [PUBLIC_KEY],
			});
		});
		const store = await buildStore();

		const answer = await startApp()(
			new Request(store, {
				signal: AbortSignal.timeout(20),
			}),
		);
		expect(answer).toMatchObject(unavailable('deadline'));
		expect(isLoaded).toBe(true);
	});

	it('serves more stores than it has slots, in turn', async ({ expect }) => {
		const token = await signToken();
		const send = startApp({
			admission: new Admission({
				pollMs: 1,
				store: {
					slots: 1,
					waitMs: 5_000,
				},
			}),
		});
		const requests = await Promise.all(
			Array.from(
				{
					length: 5,
				},
				async (_, index) =>
					buildStore({
						key: Uint8Array.of(index),
						token,
					}),
			),
		);

		const answers = await Promise.all(requests.map(send));
		expect(answers.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
	});
});
