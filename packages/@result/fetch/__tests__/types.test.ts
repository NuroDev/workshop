import type { Result } from 'better-result';
import { describe, expectTypeOf, it } from 'vite-plus/test';
import { z } from 'zod';

import type {
	AbortError,
	HttpError,
	NetworkError,
	ParseError,
	TimeoutError,
	ValidationError,
} from '#/index.ts';
import { safeFetch } from '#/index.ts';
import type { FetchError, FetchErrorFor, FetchSuccess } from '#/index.ts';

const URL = 'https://api.example.com/x';

describe('FetchSuccess<O>', () => {
	it('is Response when neither as nor schema is set', () => {
		// oxlint-disable-next-line typescript/no-empty-object-type -- `{}` is the option shape with no keys set.
		expectTypeOf<FetchSuccess<{}>>().toEqualTypeOf<Response>();
	});

	it('is BodyFormatReturnType<F> when as: F is set', () => {
		expectTypeOf<FetchSuccess<{ as: 'text' }>>().toEqualTypeOf<string>();
		expectTypeOf<FetchSuccess<{ as: 'arrayBuffer' }>>().toEqualTypeOf<ArrayBuffer>();
		expectTypeOf<FetchSuccess<{ as: 'blob' }>>().toEqualTypeOf<Blob>();
		expectTypeOf<FetchSuccess<{ as: 'formData' }>>().toEqualTypeOf<FormData>();
		expectTypeOf<FetchSuccess<{ as: 'json' }>>().toEqualTypeOf<unknown>();
	});

	it("infers the schema's parse return type when schema is set", () => {
		interface User {
			id: string;
		}
		interface O {
			schema: { parse: (input: unknown) => User };
		}
		expectTypeOf<FetchSuccess<O>>().toEqualTypeOf<User>();
	});

	it('prefers schema over as when both are set', () => {
		interface User {
			id: string;
		}
		interface O {
			as: 'json';
			schema: { parse: (input: unknown) => User };
		}
		expectTypeOf<FetchSuccess<O>>().toEqualTypeOf<User>();
	});
});

describe('FetchErrorFor<O>', () => {
	it('is just NetworkError | HttpError when no relevant options are set', () => {
		// oxlint-disable-next-line typescript/no-empty-object-type -- `{}` is the option shape with no keys set.
		expectTypeOf<FetchErrorFor<{}>>().toEqualTypeOf<NetworkError | HttpError>();
	});

	it('adds TimeoutError when timeout is set', () => {
		expectTypeOf<FetchErrorFor<{ timeout: number }>>().toEqualTypeOf<
			NetworkError | HttpError | TimeoutError
		>();
	});

	it('adds AbortError when signal is set', () => {
		expectTypeOf<FetchErrorFor<{ signal: AbortSignal }>>().toEqualTypeOf<
			NetworkError | HttpError | AbortError
		>();
	});

	it('adds ParseError when as is set (without schema)', () => {
		expectTypeOf<FetchErrorFor<{ as: 'json' }>>().toEqualTypeOf<
			NetworkError | HttpError | ParseError
		>();
	});

	it('adds ParseError and ValidationError when schema is set', () => {
		interface O {
			schema: { parse: (input: unknown) => unknown };
		}
		expectTypeOf<FetchErrorFor<O>>().toEqualTypeOf<
			NetworkError | HttpError | ParseError | ValidationError
		>();
	});

	it('combines tags when multiple narrowing options are set', () => {
		interface O {
			as: 'json';
			schema: { parse: (input: unknown) => unknown };
			signal: AbortSignal;
			timeout: number;
		}
		expectTypeOf<FetchErrorFor<O>>().toEqualTypeOf<FetchError>();
	});

	it('does not include AbortError when signal is widened with undefined', () => {
		interface O {
			signal: AbortSignal | undefined;
		}
		expectTypeOf<FetchErrorFor<O>>().toEqualTypeOf<NetworkError | HttpError>();
	});

	it('does not include TimeoutError when timeout is widened with undefined', () => {
		interface O {
			timeout: number | undefined;
		}
		expectTypeOf<FetchErrorFor<O>>().toEqualTypeOf<NetworkError | HttpError>();
	});
});

describe('safeFetch return type at the call site', () => {
	it('Result<Response, NetworkError | HttpError> with no options', () => {
		const p = safeFetch(URL);
		expectTypeOf(p).resolves.toEqualTypeOf<
			Result<Response, NetworkError | HttpError>
		>();
	});

	it('narrows by as', () => {
		const p = safeFetch(URL, { as: 'text' });
		expectTypeOf(p).resolves.toEqualTypeOf<
			Result<string, NetworkError | HttpError | ParseError>
		>();
	});

	it('narrows by schema', () => {
		const User = z.object({ id: z.string() });
		const p = safeFetch(URL, { schema: User });
		expectTypeOf(p).resolves.toEqualTypeOf<
			Result<
				{ id: string },
				NetworkError | HttpError | ParseError | ValidationError
			>
		>();
	});

	it('narrows by timeout + signal', () => {
		const p = safeFetch(URL, {
			signal: new AbortController().signal,
			timeout: 5_000,
		});
		expectTypeOf(p).resolves.toEqualTypeOf<
			Result<Response, NetworkError | HttpError | TimeoutError | AbortError>
		>();
	});

	it('returns the full FetchError union when every option is provided', () => {
		const User = z.object({ id: z.string() });
		const p = safeFetch(URL, {
			as: 'json',
			schema: User,
			signal: new AbortController().signal,
			timeout: 5_000,
		});
		expectTypeOf(p).resolves.toEqualTypeOf<Result<{ id: string }, FetchError>>();
	});
});
