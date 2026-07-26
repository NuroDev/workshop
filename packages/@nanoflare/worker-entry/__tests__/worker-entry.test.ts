import { describe, expect, it, vi } from 'vitest';
import { USER_SERVICE_BINDING } from '~/binding';
import entryWorker, { type EntryEnv } from '~/index';
import * as workerModule from '~/index';

function envReturning(response: Response): EntryEnv {
	return { USER: { fetch: () => Promise.resolve(response) } };
}

describe('entry worker', () => {
	it('proxies the request to the USER service and returns its response', async () => {
		const upstream = new Response('from the user worker', { status: 201 });
		const env = envReturning(upstream);
		const fetchSpy = vi.spyOn(env.USER, 'fetch');
		const request = new Request('http://worker.test/some/path');

		const response = await entryWorker.fetch(request, env);

		expect(response).toBe(upstream);
		expect(fetchSpy).toHaveBeenCalledWith(request);
	});

	it('logs method, path, status and duration for each request', async () => {
		const log = vi.spyOn(console, 'log').mockImplementation(() => {});
		try {
			await entryWorker.fetch(
				new Request('http://worker.test/logged?query=1', { method: 'POST' }),
				envReturning(new Response('ok', { status: 404 })),
			);

			expect(log).toHaveBeenCalledTimes(1);
			// Path only, no query string; duration in milliseconds.
			expect(log.mock.calls[0]?.[0]).toMatch(/^POST \/logged 404 \(\d+ms\)$/);
		} finally {
			log.mockRestore();
		}
	});

	it('binds the user worker under the documented binding name', () => {
		expect(USER_SERVICE_BINDING).toBe('USER');
	});

	it('exports nothing but the handler at runtime', () => {
		// workerd reads every named runtime export of a worker module as an
		// extra entrypoint and rejects non-handlers, so anything beyond
		// `default` here breaks the worker at startup. Types are erased and
		// therefore fine; the binding constant lives in `~/binding`.
		expect(Object.keys(workerModule)).toStrictEqual(['default']);
	});
});
