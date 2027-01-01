import { env } from 'cloudflare:workers';
import { beforeEach, describe, it } from 'vite-plus/test';

import fixture from '#/tests/fixtures/protocol.fixture.json' with { type: 'json' };
import {
	buildFetch,
	buildRequest,
	buildStore,
	decodeAnswer,
	ENDPOINT,
	getBlobId,
	startApp,
} from '#/tests/helpers/app.ts';
import type { Answer } from '#/tests/helpers/app.ts';
import { bytesOf } from '#/tests/helpers/bytes.ts';
import { KEY, SECONDARY_KEY } from '#/tests/helpers/entries.ts';
import { signToken } from '#/tests/helpers/github-token.ts';
import { listObjects, resetStorage, sql } from '#/tests/helpers/storage.ts';
import { mockGithubKeys } from '#/tests/mocks/github.mock.ts';

const BLOB_ID = '00000000-0000-4000-8000-000000000000';
const ORIGIN = 'https://vp-remote-cache.nuro.workers.dev';

const NOT_FOUND = {
	status: 404,
	text: 'Not found',
} as const satisfies Partial<Answer>;

const UNAUTHORIZED = {
	status: 401,
	text: 'Invalid credentials',
} as const satisfies Partial<Answer>;

beforeEach(async () => {
	await resetStorage();
	mockGithubKeys();
});

describe('every response', () => {
	it.for([
		{
			build: () => buildRequest(ORIGIN),
			name: 'an error',
			type: 'text/plain; charset=utf-8',
		},
		{
			build: async () => buildStore(),
			name: 'a store',
			type: 'application/cbor',
		},
		{
			build: () => buildFetch(),
			name: 'an exact match',
			type: 'application/cbor',
		},
		{
			build: () => buildFetch(bytesOf('other')),
			name: 'a fallback',
			type: 'application/cbor',
		},
	])(
		'forbids caching and has an ID, for $name',
		async ({ build, type }, { expect }) => {
			const send = startApp();
			await send(await buildStore());

			const { headers } = await send(await build());
			expect(headers.get('Cache-Control')).toBe('no-store');
			expect(headers.get('Content-Type')).toBe(type);
			expect(headers.get('X-Request-Id')).toMatch(/^[0-9a-f-]{36}$/u);
		},
	);
});

describe('the routes', () => {
	it.for([
		{
			method: 'GET',
			path: '/',
		},
		{
			method: 'POST',
			path: '/projects/workshop',
		},
		{
			method: 'GET',
			path: '/projects/workshop/fetch',
		},
		{
			method: 'PUT',
			path: '/projects/workshop/fetch',
		},
		{
			method: 'GET',
			path: '/projects/workshop/store',
		},
		{
			method: 'POST',
			path: `/projects/workshop/blob/${BLOB_ID}`,
		},
		{
			method: 'DELETE',
			path: `/projects/workshop/blob/${BLOB_ID}`,
		},
		{
			method: 'POST',
			path: '/projects/workshop/fetch/',
		},
		{
			method: 'POST',
			path: '/projects/workshop/fetch?x',
		},
		{
			method: 'POST',
			path: '/projects/workshop/store?x=1',
		},
		{
			method: 'GET',
			path: `/projects/workshop/blob/${BLOB_ID}?x=1`,
		},
		{
			method: 'POST',
			path: '/projects/Workshop/fetch',
		},
		{
			method: 'POST',
			path: '/projects/-workshop/fetch',
		},
		{
			method: 'POST',
			path: `/projects/${'a'.repeat(64)}/fetch`,
		},
		{
			method: 'POST',
			path: '/projects/%77orkshop/fetch',
		},
		{
			method: 'GET',
			path: '/projects/workshop/blob/0',
		},
		{
			method: 'GET',
			path: `/projects/workshop/blob/${BLOB_ID}0`,
		},
		{
			method: 'GET',
			path: `/projects/workshop/blob/${BLOB_ID.replaceAll('0', 'A')}`,
		},
	])('do not include $method $path', async ({ method, path }, { expect }) => {
		const answer = await startApp()(
			buildRequest(`${ORIGIN}${path}`, {
				method,
			}),
		);
		expect(answer).toMatchObject(NOT_FOUND);
	});

	it('do not answer `HEAD` for a blob that exists', async ({ expect }) => {
		const send = startApp();
		const stored = await send(
			await buildStore({
				blob: bytesOf('blob'),
			}),
		);

		const answer = await send(
			buildRequest(`${ENDPOINT}/blob/${getBlobId(stored)}`, {
				method: 'HEAD',
			}),
		);
		expect(answer.status).toBe(404);
	});

	it.for([
		{
			namespace: 'other',
		},
		{
			namespace: 'a'.repeat(63),
		},
	])('answer 404 for the namespace `$namespace`', async ({ namespace }, { expect }) => {
		const requests = [
			new Request(`${ORIGIN}/projects/${namespace}/fetch`, buildFetch()),
			new Request(`${ORIGIN}/projects/${namespace}/store`, await buildStore()),
			buildRequest(`${ORIGIN}/projects/${namespace}/blob/${BLOB_ID}`),
		];

		const answers = await Promise.all(requests.map(startApp()));
		expect(answers).toMatchObject([NOT_FOUND, NOT_FOUND, NOT_FOUND]);
	});
});

describe('the cache token', () => {
	const routes = [
		{
			build: () => buildFetch(),
			route: '/fetch',
		},
		{
			build: async () => buildStore(),
			route: '/store',
		},
		{
			build: () => buildRequest(`${ENDPOINT}/blob/${BLOB_ID}`),
			route: '/blob',
		},
	];

	it.for(routes)(
		'has to match before `$route` does anything',
		async ({ build }, { expect }) => {
			const github = mockGithubKeys();
			await sql('ALTER TABLE scopes RENAME TO gone');
			const send = startApp();

			const answers = await Promise.all(
				[null, '', 'wrong', `${env.CACHE_TOKEN} x`].map(async (token) => {
					const request = await build();
					request.headers.delete('X-Remote-Cache-Token');
					if (token !== null) {
						request.headers.set('X-Remote-Cache-Token', token);
					}
					return send(request);
				}),
			);
			expect(answers).toMatchObject([
				UNAUTHORIZED,
				UNAUTHORIZED,
				UNAUTHORIZED,
				UNAUTHORIZED,
			]);
			expect(github.requests).toBe(0);

			const accepted = await send(await build());
			expect(accepted.status).toBe(503);
		},
	);

	it.for(routes)(
		'refuses every request to `$route` when none is set',
		async ({ build }, { expect }) => {
			const send = startApp({
				env: {
					CACHE_TOKEN: '',
				},
			});
			const request = await build();
			request.headers.set('X-Remote-Cache-Token', '');

			const answer = await send(request);
			expect(answer).toMatchObject(UNAUTHORIZED);
		},
	);
});

describe('an upload', () => {
	it.for([
		{
			claims: {
				repository_id: '1',
			},
			expected: {
				status: 403,
				text: 'Write not permitted',
			},
			name: 'a token of another repository',
		},
		{
			claims: {
				exp: 1,
			},
			expected: UNAUTHORIZED,
			name: 'an expired token',
		},
	])('stores nothing with $name', async ({ claims, expected }, { expect }) => {
		const send = startApp();
		const token = await signToken({
			claims,
		});

		const answer = await send(
			await buildStore({
				token,
			}),
		);
		expect(answer).toMatchObject(expected);

		const fetched = await send(buildFetch());
		expect(fetched).toMatchObject(NOT_FOUND);

		const generations = await sql('SELECT * FROM generations');
		expect(generations).toEqual([]);
	});

	it('stores nothing without a GitHub token', async ({ expect }) => {
		const request = await buildStore();
		request.headers.delete('Authorization');

		const answer = await startApp()(request);
		expect(answer).toMatchObject(UNAUTHORIZED);

		const generations = await sql('SELECT * FROM generations');
		expect(generations).toEqual([]);
	});
});

describe('an entry', () => {
	it.for([
		{
			isBlobFirst: false,
			order: 'metadata first',
		},
		{
			isBlobFirst: true,
			order: 'blob first',
		},
	])(
		'comes back as it was stored, with the $order',
		async ({ isBlobFirst }, { expect }) => {
			const send = startApp();
			const stored = await send(
				await buildStore({
					blob: Uint8Array.of(0, 255, 13, 10),
					isBlobFirst,
					value: Uint8Array.of(255, 0),
				}),
			);
			const blobId = getBlobId(stored);

			const fetched = await send(buildFetch());
			expect(decodeAnswer(fetched)).toEqual({
				entries: [
					{
						blob_id: blobId,
						value: Uint8Array.of(255, 0),
					},
				],
				kind: 'exact',
			});
			expect(fetched.headers.get('Content-Length')).toBe(
				String(fetched.body.length),
			);

			const blob = await send(buildRequest(`${ENDPOINT}/blob/${blobId}`));
			expect(blob.body).toEqual(Uint8Array.of(0, 255, 13, 10));
			expect(blob.headers.get('Cache-Control')).toBe('no-store');
			expect(blob.headers.get('Content-Length')).toBe('4');
			expect(blob.headers.get('Content-Type')).toBe('application/octet-stream');
		},
	);

	it.for(fixture.fetch)(
		'is found by the bytes of the protocol for $name',
		async ({ hex }, { expect }) => {
			const send = startApp();
			await send(
				await buildStore({
					key: Uint8Array.from(fixture.expectedKey),
					secondaryKey: Uint8Array.from(fixture.expectedSecondaryKey),
				}),
			);

			const fetched = await send(
				buildFetch(KEY, SECONDARY_KEY, {
					body: Uint8Array.fromHex(hex),
				}),
			);
			expect(fetched.body.toHex()).toBe(
				// {"kind": "exact", "entries": [{"value": h'76616c7565', "blob_id": null}]}
				'a2646b696e64656578616374' +
					'67656e747269657381a26576616c75654576616c756567626c6f625f6964f6',
			);
		},
	);

	it('has a blob ID only when it has a blob, even an empty one', async ({ expect }) => {
		const send = startApp();
		const without = await send(await buildStore());
		expect(decodeAnswer(without)).toEqual({
			blob_id: null,
		});

		const empty = await send(
			await buildStore({
				blob: new Uint8Array(),
			}),
		);
		const blob = await send(buildRequest(`${ENDPOINT}/blob/${getBlobId(empty)}`));
		expect(blob).toMatchObject({
			status: 200,
			text: '',
		});
		expect(blob.headers.get('Content-Length')).toBe('0');
	});

	it('is one of several for its key, with the oldest retired', async ({ expect }) => {
		await sql('UPDATE scopes SET entries_per_key = 2');
		const send = startApp();
		const first = await send(
			await buildStore({
				blob: bytesOf('first'),
				value: bytesOf('1'),
			}),
		);
		await send(
			await buildStore({
				value: bytesOf('2'),
			}),
		);
		await send(
			await buildStore({
				value: bytesOf('3'),
			}),
		);

		const fetched = await send(buildFetch());
		expect(decodeAnswer(fetched)).toEqual({
			entries: [
				{
					blob_id: null,
					value: bytesOf('3'),
				},
				{
					blob_id: null,
					value: bytesOf('2'),
				},
			],
			kind: 'exact',
		});

		const blob = await send(buildRequest(`${ENDPOINT}/blob/${getBlobId(first)}`));
		expect(blob.text).toBe('first');

		await sql(
			`UPDATE generations SET gc_after = unixepoch() WHERE state = 'retired'`,
		);
		const gone = await send(buildRequest(`${ENDPOINT}/blob/${getBlobId(first)}`));
		expect(gone).toMatchObject(NOT_FOUND);
	});

	it('is a fallback for another key with the same secondary key', async ({
		expect,
	}) => {
		const send = startApp();
		await send(
			await buildStore({
				key: Uint8Array.of(0, 255),
			}),
		);

		const fallback = await send(buildFetch(bytesOf('other')));
		expect(decodeAnswer(fallback)).toEqual({
			key: Uint8Array.of(0, 255),
			kind: 'fallback',
		});

		const miss = await send(buildFetch(bytesOf('other'), bytesOf('other')));
		expect(miss).toMatchObject(NOT_FOUND);
	});

	it('does not show in another namespace', async ({ expect }) => {
		await sql(
			`INSERT INTO scopes (scope_id, endpoint, repository, repository_id, repository_owner_id, branch)
			SELECT 'other', 'https://vp-remote-cache.nuro.workers.dev/projects/other', repository, repository_id, repository_owner_id, branch FROM scopes`,
		);
		const send = startApp();
		const stored = await send(
			await buildStore({
				blob: bytesOf('blob'),
			}),
		);

		const fetched = await send(
			new Request(`${ORIGIN}/projects/other/fetch`, buildFetch()),
		);
		expect(fetched).toMatchObject(NOT_FOUND);

		const blob = await send(
			buildRequest(`${ORIGIN}/projects/other/blob/${getBlobId(stored)}`),
		);
		expect(blob).toMatchObject(NOT_FOUND);

		const refused = await send(
			new Request(`${ORIGIN}/projects/other/store`, await buildStore()),
		);
		expect(refused.status).toBe(403);
	});

	it('leaves its two objects in R2', async ({ expect }) => {
		await startApp()(
			await buildStore({
				blob: bytesOf('blob'),
			}),
		);

		const objects = await listObjects();
		expect(objects).toEqual([
			expect.stringMatching(/^workshop\/[0-9a-f-]{36}\/blob$/u),
			expect.stringMatching(/^workshop\/[0-9a-f-]{36}\/value$/u),
		]);
	});
});
