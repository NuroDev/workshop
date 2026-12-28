import { http, HttpResponse } from 'msw/http';

import { PUBLIC_KEY } from '#/tests/helpers/github-token.ts';
import { server } from '#/tests/mocks/server.mock.ts';

interface GithubMock {
	requests: number;
}

/**
 * Serves the public keys of GitHub, and counts the requests for them.
 */
export function mockGithubKeys(
	respond: () => Promise<Response> | Response = () =>
		HttpResponse.json({
			keys: [PUBLIC_KEY],
		}),
): GithubMock {
	const mock: GithubMock = {
		requests: 0,
	};
	server.use(
		http.get(
			'https://token.actions.githubusercontent.com/.well-known/jwks',
			async () => {
				mock.requests++;
				return respond();
			},
		),
	);
	return mock;
}
