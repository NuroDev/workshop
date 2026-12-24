import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';

export const INDEX_URL = 'https://pkgs.tailscale.com/stable/';

const SPK_URL = `${INDEX_URL}:filename`;

/**
 * Serves `spks` as Tailscale's release index, and `spk` as every download.
 */
export function mockTailscale(options: {
	spk?: () => Response;
	spks: Record<string, Record<string, string>>;
}): { downloads: number } {
	const { spk = (): Response => HttpResponse.text('hello'), spks } = options;
	const calls = {
		downloads: 0,
	};

	server.use(
		http.get(INDEX_URL, () =>
			HttpResponse.json({
				SPKs: spks,
				SPKsVersion: '1.106.6',
				Version: '1.106.6',
			}),
		),
		http.get(SPK_URL, () => {
			calls.downloads += 1;
			return spk();
		}),
	);

	return calls;
}
