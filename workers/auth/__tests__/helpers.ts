import { env } from 'cloudflare:workers';

import { app } from '#/index.ts';

/** The issuer the default test config uses. */
export const ISSUER = 'http://localhost';

/** The bindings a local conformance run uses: test sign-in switched on. */
export function localTestEnv(): Env {
	return { ...env, AUTH_TEST_SIGN_IN: 'true', BETTER_AUTH_URL: ISSUER } as Env;
}

/**
 * Sends a request to the Worker with the given bindings.
 *
 * @returns The Worker's response, with redirects left unfollowed.
 */
export async function send(
	path: string,
	init: RequestInit = {},
	bindings: Env = env,
): Promise<Response> {
	return app.fetch(
		new Request(new URL(path, ISSUER), { redirect: 'manual', ...init }),
		bindings,
	);
}

/** Cookie header value built from a response's `Set-Cookie` headers. */
export function cookiesFrom(response: Response): string {
	return response.headers
		.getSetCookie()
		.map((value) => value.split(';')[0])
		.join('; ');
}
