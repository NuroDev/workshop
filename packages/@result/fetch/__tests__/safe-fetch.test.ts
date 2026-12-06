import { HttpResponse, http } from 'msw/http';
import { describe, expect, it } from 'vite-plus/test';
import { z } from 'zod';

import {
	AbortError,
	HttpError,
	NetworkError,
	ParseError,
	TimeoutError,
	ValidationError,
	safeFetch,
} from '#/index.ts';
import { server } from '#/tests/mocks/server.ts';

const BASE = 'https://api.example.com';

describe('safeFetch', () => {
	describe('happy path', () => {
		it('returns Ok(Response) for a 200 with no body parsing', async () => {
			server.use(http.get(`${BASE}/health`, () => HttpResponse.text('ok')));

			const result = await safeFetch(`${BASE}/health`);

			expect(result.isOk()).toBe(true);
			if (result.isOk()) {
				expect(result.value).toBeInstanceOf(Response);
				expect(result.value.status).toBe(200);
			}
		});

		it('returns Ok(parsed JSON) when as: "json" is set', async () => {
			server.use(
				http.get(`${BASE}/users`, () =>
					HttpResponse.json({ id: '1', name: 'a' }),
				),
			);

			const result = await safeFetch(`${BASE}/users`, { as: 'json' });

			expect(result.isOk()).toBe(true);
			if (result.isOk()) expect(result.value).toEqual({ id: '1', name: 'a' });
		});

		it('returns Ok(parsed text) when as: "text" is set', async () => {
			server.use(http.get(`${BASE}/raw`, () => HttpResponse.text('hello world')));

			const result = await safeFetch(`${BASE}/raw`, { as: 'text' });

			expect(result.isOk()).toBe(true);
			if (result.isOk()) expect(result.value).toBe('hello world');
		});

		it('returns Ok(validated body) when schema parses successfully', async () => {
			server.use(
				http.get(`${BASE}/me`, () => HttpResponse.json({ id: '1', name: 'a' })),
			);

			const User = z.object({ id: z.string(), name: z.string() });
			const result = await safeFetch(`${BASE}/me`, { schema: User });

			expect(result.isOk()).toBe(true);
			if (result.isOk()) expect(result.value).toEqual({ id: '1', name: 'a' });
		});

		it('honours acceptStatus override (e.g. accepting 404)', async () => {
			server.use(
				http.get(`${BASE}/maybe`, () =>
					HttpResponse.text('not found', { status: 404 }),
				),
			);

			const result = await safeFetch(`${BASE}/maybe`, {
				acceptStatus: () => true,
			});

			expect(result.isOk()).toBe(true);
		});
	});

	describe('error paths', () => {
		it('returns Err(HttpError) for non-2xx status with response attached', async () => {
			server.use(
				http.get(`${BASE}/missing`, () =>
					HttpResponse.text('nope', { status: 404 }),
				),
			);

			const result = await safeFetch(`${BASE}/missing`);

			expect(result.isErr()).toBe(true);
			if (result.isErr()) {
				expect(HttpError.is(result.error)).toBe(true);
				if (HttpError.is(result.error)) {
					expect(result.error.status).toBe(404);
					expect(result.error.statusText).toBeTruthy();
					expect(result.error.response).toBeInstanceOf(Response);
					expect(result.error.url).toBe(`${BASE}/missing`);
					await expect(result.error.response.text()).resolves.toBe('nope');
				}
			}
		});

		it('returns Err(NetworkError) when fetch itself fails', async () => {
			server.use(http.get(`${BASE}/down`, () => HttpResponse.error()));

			const result = await safeFetch(`${BASE}/down`);

			expect(result.isErr()).toBe(true);
			if (result.isErr()) {
				expect(NetworkError.is(result.error)).toBe(true);
				if (NetworkError.is(result.error)) {
					expect(result.error.url).toBe(`${BASE}/down`);
					expect(result.error.cause).toBeDefined();
				}
			}
		});

		it('returns Err(ParseError) when as: "json" hits non-JSON body', async () => {
			server.use(
				http.get(`${BASE}/garbage`, () =>
					HttpResponse.text('not json', {
						headers: { 'content-type': 'application/json' },
					}),
				),
			);

			const result = await safeFetch(`${BASE}/garbage`, { as: 'json' });

			expect(result.isErr()).toBe(true);
			if (result.isErr()) {
				expect(ParseError.is(result.error)).toBe(true);
				if (ParseError.is(result.error)) expect(result.error.as).toBe('json');
			}
		});

		it('returns Err(ValidationError) when schema rejects body', async () => {
			server.use(
				http.get(`${BASE}/wrong-shape`, () =>
					HttpResponse.json({ id: 1, name: 'a' }),
				),
			);

			const User = z.object({ id: z.string(), name: z.string() });
			const result = await safeFetch(`${BASE}/wrong-shape`, { schema: User });

			expect(result.isErr()).toBe(true);
			if (result.isErr()) {
				expect(ValidationError.is(result.error)).toBe(true);
			}
		});

		it('returns Err(TimeoutError) when timeout elapses', async () => {
			server.use(
				http.get(`${BASE}/slow`, async () => {
					await new Promise((resolve) => {
						setTimeout(resolve, 200);
					});
					return HttpResponse.text('done');
				}),
			);

			const result = await safeFetch(`${BASE}/slow`, { timeout: 20 });

			expect(result.isErr()).toBe(true);
			if (result.isErr()) {
				expect(TimeoutError.is(result.error)).toBe(true);
				if (TimeoutError.is(result.error)) {
					expect(result.error.timeoutMs).toBe(20);
				}
			}
		});

		it('returns Err(AbortError) when caller signal aborts', async () => {
			server.use(
				http.get(`${BASE}/cancel-me`, async () => {
					await new Promise((resolve) => {
						setTimeout(resolve, 200);
					});
					return HttpResponse.text('done');
				}),
			);

			const controller = new AbortController();
			const promise = safeFetch(`${BASE}/cancel-me`, { signal: controller.signal });
			setTimeout(() => controller.abort(), 10);
			const result = await promise;

			expect(result.isErr()).toBe(true);
			if (result.isErr()) {
				expect(AbortError.is(result.error)).toBe(true);
			}
		});

		it('returns Err(AbortError) when caller signal is already aborted', async () => {
			server.use(http.get(`${BASE}/never`, () => HttpResponse.text('ok')));

			const controller = new AbortController();
			controller.abort();
			const result = await safeFetch(`${BASE}/never`, {
				signal: controller.signal,
			});

			expect(result.isErr()).toBe(true);
			if (result.isErr()) expect(AbortError.is(result.error)).toBe(true);
		});
	});

	describe('input shapes', () => {
		it('accepts a URL instance', async () => {
			server.use(http.get(`${BASE}/url-input`, () => HttpResponse.text('ok')));

			const result = await safeFetch(new URL(`${BASE}/url-input`));

			expect(result.isOk()).toBe(true);
		});

		it('accepts a Request instance', async () => {
			server.use(http.get(`${BASE}/req-input`, () => HttpResponse.text('ok')));

			const result = await safeFetch(new Request(`${BASE}/req-input`));

			expect(result.isOk()).toBe(true);
		});
	});
});
