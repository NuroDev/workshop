import { matchError } from 'better-result';
import type { Result } from 'better-result';
import { http, HttpResponse } from 'msw/http';
import { describe, expectTypeOf, it } from 'vite-plus/test';

import {
	AbortError,
	HttpError,
	NetworkError,
	ParseError,
	TimeoutError,
	ValidationError,
	isPermanentHttpError,
	safeFetch,
} from '#/fetch.ts';
import type {
	FetchError,
	FetchErrorFor,
	FetchSuccess,
	SafeFetchOptions,
} from '#/fetch.ts';
import { CountSchema, UserSchema, getError } from '#/tests/helpers.ts';
import type { User } from '#/tests/helpers.ts';
import { server } from '#/tests/mocks/server.mock.ts';

const API_BASE_URL = 'https://api.example.com';

function delayed(body: string): () => Promise<Response> {
	return async () => {
		await new Promise((resolve) => {
			setTimeout(resolve, 200);
		});
		return HttpResponse.text(body);
	};
}

describe('safeFetch', () => {
	it('resolves to the Response when no body reader is set', async ({ expect }) => {
		server.use(http.get(`${API_BASE_URL}/health`, () => HttpResponse.text('ok')));

		const result = await safeFetch(`${API_BASE_URL}/health`);

		const response = result.unwrapOr(undefined);
		expect(response).toBeInstanceOf(Response);
		expect(response?.status).toBe(200);
	});

	it('reads the body as JSON when as is json', async ({ expect }) => {
		server.use(
			http.get(`${API_BASE_URL}/users`, () =>
				HttpResponse.json({
					id: '1',
					name: 'a',
				}),
			),
		);

		const result = await safeFetch(`${API_BASE_URL}/users`, {
			as: 'json',
		});

		expect(result.unwrapOr(undefined)).toEqual({
			id: '1',
			name: 'a',
		});
	});

	it('reads the body as text when as is text', async ({ expect }) => {
		server.use(
			http.get(`${API_BASE_URL}/raw`, () => HttpResponse.text('hello world')),
		);

		const result = await safeFetch(`${API_BASE_URL}/raw`, {
			as: 'text',
		});

		expect(result.unwrapOr(undefined)).toBe('hello world');
	});

	it('resolves to the validated body when the schema accepts it', async ({
		expect,
	}) => {
		server.use(
			http.get(`${API_BASE_URL}/me`, () =>
				HttpResponse.json({
					id: '1',
					name: 'a',
				}),
			),
		);

		const result = await safeFetch(`${API_BASE_URL}/me`, {
			schema: UserSchema,
		});

		expect(result.unwrapOr(undefined)).toEqual({
			id: '1',
			name: 'a',
		});
	});

	it('accepts a status that `acceptStatus` allows', async ({ expect }) => {
		server.use(
			http.get(`${API_BASE_URL}/maybe`, () =>
				HttpResponse.text('not found', {
					status: 404,
				}),
			),
		);

		const result = await safeFetch(`${API_BASE_URL}/maybe`, {
			acceptStatus: () => true,
		});

		expect(result.isOk()).toBe(true);
	});

	it('returns `HttpError` with the unread response for a non-2xx status', async ({
		expect,
	}) => {
		server.use(
			http.get(`${API_BASE_URL}/missing`, () =>
				HttpResponse.text('nope', {
					status: 404,
				}),
			),
		);

		const result = await safeFetch(`${API_BASE_URL}/missing`);

		const error = getError(result);
		expect(HttpError.is(error)).toBe(true);

		if (!HttpError.is(error)) return;

		expect(error.status).toBe(404);
		expect(error.url).toBe(`${API_BASE_URL}/missing`);
		await expect(error.response.text()).resolves.toBe('nope');
	});

	it('returns `NetworkError` when fetch rejects', async ({ expect }) => {
		server.use(http.get(`${API_BASE_URL}/down`, () => HttpResponse.error()));

		const result = await safeFetch(`${API_BASE_URL}/down`);

		const error = getError(result);
		expect(NetworkError.is(error)).toBe(true);

		if (!NetworkError.is(error)) return;

		expect(error.url).toBe(`${API_BASE_URL}/down`);
		expect(error.cause).toBeDefined();
	});

	it('returns `ParseError` when the body is not valid JSON', async ({ expect }) => {
		server.use(
			http.get(`${API_BASE_URL}/garbage`, () =>
				HttpResponse.text('not json', {
					headers: {
						'content-type': 'application/json',
					},
				}),
			),
		);

		const result = await safeFetch(`${API_BASE_URL}/garbage`, {
			schema: UserSchema,
		});

		const error = getError(result);
		expect(ParseError.is(error)).toBe(true);

		if (!ParseError.is(error)) return;

		expect(error.as).toBe('json');
	});

	it.for([
		{
			name: 'throws',
			validate: () => {
				throw new Error('no validator');
			},
		},
		{
			name: 'rejects',
			validate: async () => {
				throw new Error('no validator');
			},
		},
	])('returns `ParseError` when the schema $name', async ({ validate }, { expect }) => {
		server.use(http.get(`${API_BASE_URL}/me`, () => HttpResponse.json({})));

		const result = await safeFetch(`${API_BASE_URL}/me`, {
			schema: {
				'~standard': {
					validate,
					vendor: 'test',
					version: 1,
				},
			},
		});

		const error = getError(result);
		expect(ParseError.is(error)).toBe(true);

		if (!ParseError.is(error)) return;

		expect(error.message).toBe(
			`Failed to parse ${API_BASE_URL}/me as json: no validator`,
		);
	});

	it('returns `ValidationError` with the issues when the schema rejects the body', async ({
		expect,
	}) => {
		server.use(
			http.get(`${API_BASE_URL}/wrong-shape`, () =>
				HttpResponse.json({
					id: 1,
					name: 'a',
				}),
			),
		);

		const result = await safeFetch(`${API_BASE_URL}/wrong-shape`, {
			schema: UserSchema,
		});

		const error = getError(result);
		expect(ValidationError.is(error)).toBe(true);
		if (!ValidationError.is(error)) return;
		expect(error.issues.map((issue) => issue.path)).toEqual([['id']]);
	});

	it('returns `TimeoutError` when the timeout elapses', async ({ expect }) => {
		server.use(http.get(`${API_BASE_URL}/slow`, delayed('done')));

		const result = await safeFetch(`${API_BASE_URL}/slow`, {
			timeout: 20,
		});

		const error = getError(result);
		expect(TimeoutError.is(error)).toBe(true);

		if (!TimeoutError.is(error)) return;

		expect(error.timeoutMs).toBe(20);
	});

	it('returns `AbortError` when the caller signal aborts mid-request', async ({
		expect,
	}) => {
		server.use(http.get(`${API_BASE_URL}/cancel-me`, delayed('done')));

		const controller = new AbortController();
		const pending = safeFetch(`${API_BASE_URL}/cancel-me`, {
			signal: controller.signal,
			timeout: 5_000,
		});
		setTimeout(() => {
			controller.abort();
		}, 10);
		const result = await pending;

		expect(AbortError.is(getError(result))).toBe(true);
	});

	it('returns `AbortError` when the caller signal is already aborted', async ({
		expect,
	}) => {
		server.use(http.get(`${API_BASE_URL}/never`, () => HttpResponse.text('ok')));

		const result = await safeFetch(`${API_BASE_URL}/never`, {
			signal: AbortSignal.abort(),
		});

		expect(AbortError.is(getError(result))).toBe(true);
	});

	it('returns `AbortError` when the caller signal times out without the timeout option', async ({
		expect,
	}) => {
		server.use(http.get(`${API_BASE_URL}/caller-timeout`, delayed('done')));

		const result = await safeFetch(`${API_BASE_URL}/caller-timeout`, {
			signal: AbortSignal.timeout(20),
		});

		expect(AbortError.is(getError(result))).toBe(true);
	});

	it('treats a null signal as no signal', async ({ expect }) => {
		server.use(
			http.get(`${API_BASE_URL}/null-signal`, () => HttpResponse.text('ok')),
		);

		const result = await safeFetch(`${API_BASE_URL}/null-signal`, {
			signal: null,
		});

		expect(result.isOk()).toBe(true);
	});

	it.for([
		{
			input: () => new URL(`${API_BASE_URL}/url-input`),
			name: 'URL',
		},
		{
			input: () => new Request(`${API_BASE_URL}/req-input`),
			name: 'Request',
		},
	])('accepts a `$name` as input', async ({ input }, { expect }) => {
		server.use(
			http.get(`${API_BASE_URL}/url-input`, () => HttpResponse.text('ok')),
			http.get(`${API_BASE_URL}/req-input`, () => HttpResponse.text('ok')),
		);

		const result = await safeFetch(input());

		expect(result.isOk()).toBe(true);
	});
});

describe('fetch errors', () => {
	it('describe a cause that is not an `Error`', ({ expect }) => {
		const error = new NetworkError({
			cause: 'ECONNREFUSED',
			url: API_BASE_URL,
		});

		expect(error.message).toBe(
			`Network request to ${API_BASE_URL} failed: ECONNREFUSED`,
		);
	});

	it('match exhaustively over `FetchError`', ({ expect }) => {
		const errors: Array<FetchError> = [
			new AbortError({
				url: API_BASE_URL,
			}),
			new HttpError({
				response: new Response(null, {
					status: 404,
				}),
				url: API_BASE_URL,
			}),
			new NetworkError({
				cause: new Error('x'),
				url: API_BASE_URL,
			}),
			new ParseError({
				as: 'json',
				cause: new Error('x'),
				url: API_BASE_URL,
			}),
			new TimeoutError({
				timeoutMs: 1,
				url: API_BASE_URL,
			}),
			new ValidationError({
				issues: [
					{
						message: 'x',
					},
				],
				url: API_BASE_URL,
			}),
		];

		const tags = errors.map((error) =>
			matchError(error, {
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

describe('isPermanentHttpError', () => {
	it.for([
		{
			isPermanent: true,
			status: 400,
		},
		{
			isPermanent: true,
			status: 404,
		},
		{
			isPermanent: false,
			status: 408,
		},
		{
			isPermanent: false,
			status: 429,
		},
		{
			isPermanent: false,
			status: 500,
		},
		{
			isPermanent: false,
			status: 503,
		},
	])('is $isPermanent for a $status', ({ isPermanent, status }, { expect }) => {
		const error = new HttpError({
			response: new Response(null, {
				status,
			}),
			url: API_BASE_URL,
		});

		expect(isPermanentHttpError(error)).toBe(isPermanent);
	});

	it('is false for an error that is not an `HttpError`', ({ expect }) => {
		const error = new TimeoutError({
			timeoutMs: 1,
			url: API_BASE_URL,
		});

		expect(isPermanentHttpError(error)).toBe(false);
	});
});

describe('safeFetch types', () => {
	it('narrow the success type to the options', () => {
		// oxlint-disable-next-line typescript/no-empty-object-type -- `{}` is the option shape with no keys set.
		expectTypeOf<FetchSuccess<{}>>().toEqualTypeOf<Response>();
		expectTypeOf<FetchSuccess<{ as: 'text' }>>().toEqualTypeOf<string>();
		expectTypeOf<FetchSuccess<{ as: 'arrayBuffer' }>>().toEqualTypeOf<ArrayBuffer>();
		expectTypeOf<FetchSuccess<{ as: 'json' }>>().toEqualTypeOf<unknown>();
		expectTypeOf<
			FetchSuccess<{ as: 'text'; schema: typeof UserSchema }>
		>().toEqualTypeOf<{
			id: string;
			name: string;
		}>();
	});

	it('narrow the error union to the options', () => {
		// oxlint-disable-next-line typescript/no-empty-object-type -- `{}` is the option shape with no keys set.
		expectTypeOf<FetchErrorFor<{}>>().toEqualTypeOf<NetworkError | HttpError>();
		expectTypeOf<FetchErrorFor<{ timeout: number }>>().toEqualTypeOf<
			NetworkError | HttpError | TimeoutError
		>();
		expectTypeOf<FetchErrorFor<{ signal: AbortSignal }>>().toEqualTypeOf<
			NetworkError | HttpError | AbortError
		>();
		expectTypeOf<FetchErrorFor<{ as: 'json' }>>().toEqualTypeOf<
			NetworkError | HttpError | ParseError
		>();
		expectTypeOf<FetchErrorFor<{ schema: typeof UserSchema }>>().toEqualTypeOf<
			NetworkError | HttpError | ParseError | ValidationError
		>();
		expectTypeOf<FetchErrorFor<{ signal: AbortSignal | undefined }>>().toEqualTypeOf<
			NetworkError | HttpError
		>();
	});

	it('narrow the result at the call site', () => {
		expectTypeOf(async () => safeFetch(API_BASE_URL)).returns.resolves.toEqualTypeOf<
			Result<Response, NetworkError | HttpError>
		>();
		expectTypeOf(async () =>
			safeFetch(API_BASE_URL, {
				schema: UserSchema,
				signal: new AbortController().signal,
				timeout: 5_000,
			}),
		).returns.resolves.toEqualTypeOf<Result<User, FetchError>>();
	});

	it('infer a literal `as` at the call site', () => {
		expectTypeOf(async () =>
			safeFetch(API_BASE_URL, {
				as: 'text',
			}),
		).returns.resolves.toEqualTypeOf<
			Result<string, NetworkError | HttpError | ParseError>
		>();
	});

	it('narrow the success type to the schema output', () => {
		expectTypeOf(async () =>
			safeFetch(API_BASE_URL, {
				schema: CountSchema,
			}),
		).returns.resolves.toEqualTypeOf<
			Result<
				{ count: number },
				NetworkError | HttpError | ParseError | ValidationError
			>
		>();
	});

	it('reject an unknown body reader', () => {
		expectTypeOf<{ as: 'text' }>().toExtend<SafeFetchOptions>();
		expectTypeOf<{ as: 'xml' }>().not.toExtend<SafeFetchOptions>();
	});
});
