import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';

const ACCOUNT_URL = `https://api.cloudflare.com/client/v4/accounts/f9f79265f388666de8122cfb508d7776`;

/**
 * Serves the domains and the `workers.dev` URL of `my-worker`.
 */
export function mockWorker(options: {
	domains?: Array<string>;
	workersDev?: boolean;
}): void {
	const { domains = [], workersDev = false } = options;

	mockRead(`${ACCOUNT_URL}/workers/workers/my-worker`, () =>
		HttpResponse.json({
			result: {
				references: {
					domains: domains.map((hostname) => ({
						hostname,
						id: '1',
					})),
				},
				subdomain: {
					enabled: workersDev,
					url: 'https://my-worker.example.workers.dev',
				},
			},
		}),
	);
}

/**
 * Serves the Previews of `my-worker`, by branch. Any other branch is a 404.
 */
export function mockPreviews(
	urlsByBranch: Record<string, Array<string> | undefined>,
): void {
	mockRead(`${ACCOUNT_URL}/workers/workers/my-worker/previews/:branch`, (request) => {
		const branch = decodeURIComponent(request.url.split('/').at(-1) ?? '');
		const urls = urlsByBranch[branch];

		return urls
			? HttpResponse.json({
					result: {
						urls,
					},
				})
			: new HttpResponse(null, {
					status: 404,
				});
	});
}

/**
 * Serves a build log, one page for each cursor. With `isEndless`, every page says that
 * another one follows.
 */
export function mockLog(
	pages: Array<Array<string>>,
	options: { isEndless?: boolean } = {},
): { reads: number } {
	const mock = {
		reads: 0,
	};

	mockRead(`${ACCOUNT_URL}/builds/builds/build-1/logs`, (request) => {
		mock.reads += 1;
		const cursor = new URL(request.url).searchParams.get('cursor');
		const page = cursor === null ? 0 : Number(cursor.replace('page+', ''));

		return HttpResponse.json({
			result: {
				cursor: `page+${page + 1}`,
				lines: (pages[page] ?? []).map((text) => [1_746_067_739_132, text]),
				truncated: options.isEndless === true || page + 1 < pages.length,
			},
		});
	});

	return mock;
}

/**
 * Answers every read of the Cloudflare API with whatever `respond` returns.
 */
export function mockCloudflareResponse(respond: () => Response): void {
	mockRead(`${ACCOUNT_URL}/*`, respond);
}

function mockRead(url: string, respond: (request: Request) => Response): void {
	server.use(
		http.get(url, ({ request }) =>
			request.headers.get('Authorization') === 'Bearer test-token'
				? respond(request)
				: new HttpResponse(null, {
						status: 401,
					}),
		),
	);
}
