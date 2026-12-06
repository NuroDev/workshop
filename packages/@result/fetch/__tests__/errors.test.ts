import { matchError } from 'better-result';
import { describe, expect, it } from 'vite-plus/test';

import {
	AbortError,
	HttpError,
	NetworkError,
	ParseError,
	TimeoutError,
	ValidationError,
} from '#/index.ts';
import type { FetchError } from '#/index.ts';

describe('tagged errors', () => {
	it('NetworkError carries a derived message and cause', () => {
		const cause = new Error('ECONNREFUSED');
		const err = new NetworkError({ cause, url: 'https://x.example' });

		expect(err._tag).toBe('NetworkError');
		expect(err.url).toBe('https://x.example');
		expect(err.cause).toBe(cause);
		expect(err.message).toContain('ECONNREFUSED');
		expect(NetworkError.is(err)).toBe(true);
	});

	it('HttpError derives status, statusText and message from the Response', () => {
		const response = new Response('boom', { status: 500, statusText: 'Internal' });
		const err = new HttpError({ response, url: 'https://x.example' });

		expect(err._tag).toBe('HttpError');
		expect(err.status).toBe(500);
		expect(err.statusText).toBe('Internal');
		expect(err.response).toBe(response);
		expect(err.message).toContain('500');
	});

	it('TimeoutError records the timeout value', () => {
		const err = new TimeoutError({ timeoutMs: 1234, url: 'https://x.example' });

		expect(err._tag).toBe('TimeoutError');
		expect(err.timeoutMs).toBe(1234);
		expect(err.message).toContain('1234');
	});

	it('matchError exhaustively branches over the FetchError union', () => {
		const errors: Array<FetchError> = [
			new AbortError({ url: 'https://x.example' }),
			new HttpError({
				response: new Response(null, { status: 404, statusText: 'Not Found' }),
				url: 'https://x.example',
			}),
			new NetworkError({ cause: new Error('x'), url: 'https://x.example' }),
			new ParseError({
				as: 'json',
				cause: new Error('x'),
				url: 'https://x.example',
			}),
			new TimeoutError({ timeoutMs: 1, url: 'https://x.example' }),
			new ValidationError({ cause: new Error('x'), url: 'https://x.example' }),
		];

		const tags = errors.map((e) =>
			matchError(e, {
				AbortError: () => 'abort',
				HttpError: () => 'http',
				NetworkError: () => 'network',
				ParseError: () => 'parse',
				TimeoutError: () => 'timeout',
				ValidationError: () => 'validation',
			}),
		);

		expect(tags).toEqual([
			'abort',
			'http',
			'network',
			'parse',
			'timeout',
			'validation',
		]);
	});
});
