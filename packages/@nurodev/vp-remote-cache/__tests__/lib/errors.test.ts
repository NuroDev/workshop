import { describe, it } from 'vite-plus/test';

import { attempt, CacheError, errorResponse } from '#/lib/errors.ts';
import type { ErrorCode } from '#/lib/errors.ts';
import { getCode } from '#/tests/helpers/result.ts';

const RESPONSES = [
	{
		body: 'Not found',
		code: 'blob_missing',
		status: 404,
	},
	{
		body: 'Service unavailable (concurrency_limit)',
		code: 'concurrency_limit',
		status: 503,
	},
	{
		body: 'Service unavailable (deadline)',
		code: 'deadline',
		status: 503,
	},
	{
		body: 'Invalid credentials',
		code: 'invalid_cache_token',
		status: 401,
	},
	{
		body: 'Invalid request',
		code: 'invalid_request',
		status: 400,
	},
	{
		body: 'Invalid credentials',
		code: 'invalid_token',
		status: 401,
	},
	{
		body: 'Not found',
		code: 'miss',
		status: 404,
	},
	{
		body: 'Service unavailable (publication_guard)',
		code: 'publication_guard',
		status: 503,
	},
	{
		body: 'Request too large',
		code: 'size_limit',
		status: 413,
	},
	{
		body: 'Service unavailable (unavailable)',
		code: 'unavailable',
		status: 503,
	},
	{
		body: 'Operation failed',
		code: 'unexpected',
		status: 500,
	},
	{
		body: 'Not found',
		code: 'unknown_route',
		status: 404,
	},
	{
		body: 'Not found',
		code: 'unknown_scope',
		status: 404,
	},
	{
		body: 'Write not permitted',
		code: 'write_policy',
		status: 403,
	},
] as const satisfies Array<{ body: string; code: ErrorCode; status: number }>;

describe('`errorResponse`', () => {
	it.for(RESPONSES)('answers $code', async ({ body, code, status }, { expect }) => {
		const response = errorResponse(
			new CacheError({
				code,
			}),
		);
		expect(response.status).toBe(status);
		expect(Object.fromEntries(response.headers)).toEqual({
			'cache-control': 'no-store',
			'content-type': 'text/plain; charset=utf-8',
			...(status === 503 && {
				'retry-after': '60',
			}),
		});

		const text = await response.text();
		expect(text).toBe(body);
	});
});

describe('`attempt`', () => {
	it('returns what the call resolved to', async ({ expect }) => {
		const result = await attempt(async () => 'object');
		expect(result.unwrapOr(null)).toBe('object');
	});

	it('turns a rejection into `unexpected`, and keeps its cause', async ({ expect }) => {
		const cause = new Error('R2 is down');

		const result = await attempt(async () => {
			throw cause;
		});
		expect(result).toMatchObject({
			error: {
				cause,
				code: 'unexpected',
			},
		});
	});

	it('turns a rejection into the code that the caller names', async ({ expect }) => {
		const result = await attempt(async () => {
			throw new Error('R2 is down');
		}, 'unavailable');
		expect(getCode(result)).toBe('unavailable');
	});
});
