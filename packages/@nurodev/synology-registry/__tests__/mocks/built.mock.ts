import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';
import { BUILT_RELEASE_URL } from '#/tests/worker.ts';

/**
 * Serves the release that the built package builds its `.spk` for.
 */
export function mockBuilt(
	options: {
		build?: string;
		version?: string;
	} = {},
): void {
	const { build = 'a1b2c3d4', version = '2.0.0-1' } = options;

	server.use(
		http.get(BUILT_RELEASE_URL, () =>
			HttpResponse.json({
				build,
				version,
			}),
		),
	);
}
