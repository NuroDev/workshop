import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';

const REGISTRY_URL = 'https://registry.npmjs.org';
const STAGE_URL = `${REGISTRY_URL}/-/stage`;

/**
 * Serves staged versions in pages, to the test token only.
 */
export function mockStagedReleases(items: Array<unknown>): { reads: number } {
	const mock = {
		reads: 0,
	};

	server.use(
		http.get(STAGE_URL, ({ request }) => {
			mock.reads += 1;
			if (request.headers.get('Authorization') !== 'Bearer test-npm-token') {
				return new HttpResponse(null, {
					status: 401,
				});
			}

			const { searchParams } = new URL(request.url);
			const page = Number(searchParams.get('page'));
			const perPage = Number(searchParams.get('perPage'));

			return HttpResponse.json({
				items: items.slice(page * perPage, (page + 1) * perPage),
				page,
				perPage,
				total: items.length,
			});
		}),
	);

	return mock;
}

/**
 * Answers a read of the staged versions with whatever `respond` returns.
 */
export function mockStagedResponse(respond: () => Response): { reads: number } {
	const mock = {
		reads: 0,
	};

	server.use(
		http.get(STAGE_URL, () => {
			mock.reads += 1;
			return respond();
		}),
	);

	return mock;
}

/**
 * Answers a check of each version, such as `@nurodev/vlr-gg/1.2.0`, with its status here.
 * Any other version is not public.
 */
export function mockVersions(statusByVersion: Record<string, number> = {}): void {
	server.use(
		http.head(`${REGISTRY_URL}/*`, ({ request }) => {
			const version = new URL(request.url).pathname.slice(1);
			return new HttpResponse(null, {
				status: statusByVersion[version] ?? 404,
			});
		}),
	);
}
