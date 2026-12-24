import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';
import { UPSTREAM_URL } from '#/tests/worker.ts';

/**
 * Serves the index of the upstream package, naming `version`, and `spk` as every download
 * of its `.spk`.
 */
export function mockUpstream(
	options: {
		spk?: () => Response;
		version?: string;
	} = {},
): { downloads: number } {
	const { spk = (): Response => HttpResponse.text('hello'), version = '1.0.0' } =
		options;
	const calls = {
		downloads: 0,
	};

	server.use(
		http.get(`${UPSTREAM_URL}index.json`, () =>
			HttpResponse.json({
				version,
			}),
		),
		http.get(`${UPSTREAM_URL}spk/:filename`, () => {
			calls.downloads += 1;
			return spk();
		}),
	);

	return calls;
}
