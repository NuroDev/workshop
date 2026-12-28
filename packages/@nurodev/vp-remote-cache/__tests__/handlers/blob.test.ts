import { env } from 'cloudflare:workers';
import { beforeEach, describe, it } from 'vite-plus/test';

import { Admission } from '#/lib/admission.ts';
import {
	buildRequest,
	buildStore,
	ENDPOINT,
	getBlobId,
	startApp,
} from '#/tests/helpers/app.ts';
import { overrideBucket } from '#/tests/helpers/bucket.ts';
import { bytesOf } from '#/tests/helpers/bytes.ts';
import { resetStorage } from '#/tests/helpers/storage.ts';
import { mockGithubKeys } from '#/tests/mocks/github.mock.ts';

beforeEach(async () => {
	await resetStorage();
	mockGithubKeys();
});

async function storeBlob(): Promise<Request> {
	const stored = await startApp()(
		await buildStore({
			blob: bytesOf('blob'),
		}),
	);
	return buildRequest(`${ENDPOINT}/blob/${getBlobId(stored)}`);
}

describe('a blob', () => {
	it.for([
		{
			expected: {
				status: 503,
				text: 'Service unavailable (unavailable)',
			},
			get: async () => {
				throw new Error('Broken');
			},
			name: 'R2 fails',
		},
		{
			expected: {
				status: 503,
				text: 'Service unavailable (unavailable)',
			},
			get: async (key: string) => {
				await env.ARTIFACTS.put(key, 'longer than it was');
				return env.ARTIFACTS.get(key);
			},
			name: 'the object has another size',
		},
		{
			expected: {
				status: 404,
				text: 'Not found',
			},
			get: async () => null,
			name: 'the object is gone',
		},
	])('is not served when $name', async ({ expected, get }, { expect }) => {
		const request = await storeBlob();

		const answer = await startApp({
			env: {
				ARTIFACTS: overrideBucket({
					get,
				}),
			},
		})(request);
		expect(answer).toMatchObject(expected);
	});

	it('waits for a slot like any other read', async ({ expect }) => {
		const request = await storeBlob();

		const answer = await startApp({
			admission: new Admission({
				read: {
					slots: 0,
					waitMs: 0,
				},
			}),
		})(request);
		expect(answer).toMatchObject({
			status: 503,
			text: 'Service unavailable (concurrency_limit)',
		});
	});
});
