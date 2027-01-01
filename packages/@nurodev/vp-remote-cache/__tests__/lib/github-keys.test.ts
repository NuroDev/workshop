import { HttpResponse } from 'msw/http';
import { afterEach, describe, it, vi } from 'vite-plus/test';

import { GithubKeys } from '#/lib/github-keys.ts';
import { generateKeys, KEY_ID, PUBLIC_KEY } from '#/tests/helpers/github-token.ts';
import { getCode } from '#/tests/helpers/result.ts';
import { mockGithubKeys } from '#/tests/mocks/github.mock.ts';

const MINUTE = 60_000;
const ROTATED_KEY = {
	...PUBLIC_KEY,
	kid: 'rotated',
};

function advanceClock(ms: number): void {
	const now = Date.now();
	vi.useFakeTimers({
		toFake: ['Date'],
	});
	vi.setSystemTime(now + ms);
}

async function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(resolve, ms);
	});
}

afterEach(() => {
	vi.useRealTimers();
});

describe('`GithubKeys`', () => {
	it('reads the keys once for 10 minutes', async ({ expect }) => {
		const github = mockGithubKeys();
		const keys = new GithubKeys();

		const first = await keys.find(KEY_ID);
		expect(first.unwrapOr(null)).toEqual(PUBLIC_KEY);

		advanceClock(10 * MINUTE - 1_000);
		await keys.find(KEY_ID);
		expect(github.requests).toBe(1);

		advanceClock(1_000);
		await keys.find(KEY_ID);
		expect(github.requests).toBe(2);
	});

	it('reads the keys again for an unknown key, once every 30 seconds', async ({
		expect,
	}) => {
		const published = [PUBLIC_KEY];
		const github = mockGithubKeys(() =>
			HttpResponse.json({
				keys: published,
			}),
		);
		const keys = new GithubKeys();
		await keys.find(KEY_ID);
		published.push(ROTATED_KEY);

		advanceClock(29_000);
		const early = await keys.find('rotated');
		expect(getCode(early)).toBe('invalid_token');
		expect(github.requests).toBe(1);

		advanceClock(1_000);
		const late = await keys.find('rotated');
		expect(getCode(late)).toBeNull();
		expect(github.requests).toBe(2);
	});

	it('reads the keys at most once every 30 seconds while GitHub is down', async ({
		expect,
	}) => {
		const github = mockGithubKeys(() => HttpResponse.error());
		const keys = new GithubKeys();

		const first = await keys.find(KEY_ID);
		const second = await keys.find(KEY_ID);
		expect([getCode(first), getCode(second)]).toEqual(['unavailable', 'unavailable']);
		expect(github.requests).toBe(1);

		advanceClock(30_000);
		await keys.find(KEY_ID);
		expect(github.requests).toBe(2);
	});

	it('keeps the keys that it has when a later read fails', async ({ expect }) => {
		mockGithubKeys();
		const keys = new GithubKeys();
		await keys.find(KEY_ID);

		mockGithubKeys(() => HttpResponse.error());
		advanceClock(MINUTE);
		const unknown = await keys.find('rotated');
		expect(getCode(unknown)).toBe('unavailable');

		const known = await keys.find(KEY_ID);
		expect(getCode(known)).toBeNull();
	});

	it('does not use the keys that it has after 10 minutes', async ({ expect }) => {
		mockGithubKeys();
		const keys = new GithubKeys();
		await keys.find(KEY_ID);

		mockGithubKeys(() => HttpResponse.error());
		advanceClock(10 * MINUTE);
		const found = await keys.find(KEY_ID);
		expect(getCode(found)).toBe('unavailable');
	});

	it.for([
		{
			code: null,
			name: 'the keys',
			respond: () =>
				HttpResponse.json({
					keys: [PUBLIC_KEY],
				}),
		},
		{
			code: 'unavailable',
			name: 'the failure',
			respond: () => HttpResponse.error(),
		},
	])(
		'shares $name of one read between requests',
		async ({ code, respond }, { expect }) => {
			const github = mockGithubKeys(async () => {
				await sleep(60);
				return respond();
			});
			const keys = new GithubKeys();

			const found = await Promise.all(
				Array.from(
					{
						length: 5,
					},
					async () => keys.find(KEY_ID),
				),
			);
			expect(new Set(found.map(getCode))).toEqual(new Set([code]));
			expect(github.requests).toBe(1);
		},
	);

	it('stops waiting for a read that never ends', async ({ expect }) => {
		const { promise, resolve } = Promise.withResolvers<Response>();
		mockGithubKeys(async () => promise);
		const keys = new GithubKeys();
		const cancelled = keys.find(KEY_ID);
		await sleep(30);

		const github = mockGithubKeys();
		advanceClock(5_000);
		const found = await keys.find(KEY_ID);
		expect(getCode(found)).toBeNull();
		expect(github.requests).toBe(1);

		resolve(HttpResponse.error());
		await cancelled;
	});

	it('gives up on a slow read after 5 seconds', async ({ expect }) => {
		vi.useFakeTimers({
			toFake: ['Date', 'clearTimeout', 'setTimeout'],
		});
		const { promise, resolve } = Promise.withResolvers<Response>();
		mockGithubKeys(async () => promise);

		const finding = new GithubKeys().find(KEY_ID);
		await vi.advanceTimersByTimeAsync(5_000);
		const found = await finding;
		expect(getCode(found)).toBe('unavailable');

		resolve(HttpResponse.error());
	});

	it.for([
		{
			name: 'a status other than 200',
			respond: () =>
				HttpResponse.json(
					{
						keys: [PUBLIC_KEY],
					},
					{
						status: 203,
					},
				),
		},
		{
			name: 'a redirect',
			respond: () =>
				HttpResponse.redirect(
					'https://token.actions.githubusercontent.com/',
					302,
				),
		},
		{
			name: 'a body that is not JSON',
			respond: () => HttpResponse.text('keys'),
		},
		{
			name: 'JSON of another shape',
			respond: () =>
				HttpResponse.json({
					keys: PUBLIC_KEY,
				}),
		},
		{
			name: 'more than 64 KiB',
			respond: () =>
				HttpResponse.json({
					keys: [PUBLIC_KEY],
					padding: 'x'.repeat(64 * 1_024),
				}),
		},
		{
			name: 'no body',
			respond: () => new HttpResponse(null),
		},
	])(
		'is unavailable when GitHub answers with $name',
		async ({ respond }, { expect }) => {
			mockGithubKeys(respond);

			const found = await new GithubKeys().find(KEY_ID);
			expect(getCode(found)).toBe('unavailable');
		},
	);

	it('skips the keys that cannot verify a token', async ({ expect }) => {
		const { jwk: weakKey } = await generateKeys({
			modulusLength: 1_024,
		});
		const unusable = [
			{
				...PUBLIC_KEY,
				kid: 'other-type',
				kty: 'EC',
			},
			{
				...PUBLIC_KEY,
				kid: 'other-use',
				use: 'enc',
			},
			{
				...PUBLIC_KEY,
				alg: 'RS512',
				kid: 'other-algorithm',
			},
			{
				...PUBLIC_KEY,
				kid: 'no-modulus',
				n: undefined,
			},
			{
				...weakKey,
				kid: 'weak',
			},
		];
		mockGithubKeys(() =>
			HttpResponse.json({
				keys: [
					null,
					...unusable,
					{
						...PUBLIC_KEY,
						alg: undefined,
						kid: 'minimal',
						use: undefined,
					},
				],
			}),
		);
		const keys = new GithubKeys();

		const skipped = await Promise.all(
			unusable.map(async ({ kid }) => keys.find(kid)),
		);
		expect(new Set(skipped.map(getCode))).toEqual(new Set(['invalid_token']));

		const minimal = await keys.find('minimal');
		expect(getCode(minimal)).toBeNull();
	});
});
