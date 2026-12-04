import type { BetterAuthPlugin } from 'better-auth';
import { createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { z } from 'zod';

/** The user the OpenID conformance suite signs in as. */
export const TEST_USER = {
	email: 'conformance@example.test',
	name: 'Conformance Tester',
} as const;

/** Hosts that can never serve production traffic. */
const LOCAL_HOSTNAME = /^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$/;

/** The environment values that decide whether test sign-in exists. */
export interface TestSignInEnv {
	AUTH_TEST_SIGN_IN?: string;
	BETTER_AUTH_URL: string;
}

/**
 * Whether the test-only sign-in path is mounted. Both conditions must hold:
 * local or test config sets `AUTH_TEST_SIGN_IN=true`, and the issuer is a
 * loopback or `*.localhost` host (RFC 6761), which no deployed Worker can
 * serve. A flag set by mistake on a deployed Worker therefore does nothing.
 *
 * @returns `true` only for an explicitly flagged local issuer.
 */
export function isTestSignInEnabled(env: TestSignInEnv): boolean {
	if (env.AUTH_TEST_SIGN_IN !== 'true') return false;

	return LOCAL_HOSTNAME.test(new URL(env.BETTER_AUTH_URL).hostname);
}

/* oxlint-disable explicit-function-return-type -- inferred so the endpoint stays typed */
/**
 * Better Auth plugin that signs in {@link TEST_USER} without a passkey, so the
 * conformance suite's scripted browser can complete an authorization request.
 * The OAuth provider's after-hook resumes the request from `oauth_query`,
 * exactly as it does after a passkey sign-in.
 *
 * @returns The plugin. Mount it only when {@link isTestSignInEnabled} is true.
 */
export function testSignIn() {
	return {
		endpoints: {
			testSignIn: createAuthEndpoint(
				'/test/sign-in',
				{
					body: z.object({ oauth_query: z.string().optional() }),
					metadata: {
						// The sign-in page posts a plain HTML form, which the
						// conformance suite's scripted browser can submit.
						allowedMediaTypes: [
							'application/x-www-form-urlencoded',
							'application/json',
						],
					},
					method: 'POST',
				},
				async (ctx) => {
					const { internalAdapter } = ctx.context;
					const user =
						(await internalAdapter.findUserByEmail(TEST_USER.email))?.user ??
						(await internalAdapter.createUser(
							{ ...TEST_USER, emailVerified: true },
							{ method: 'test-sign-in' },
						));
					const session = await internalAdapter.createSession(user.id);

					await setSessionCookie(ctx, { session, user });

					if (!ctx.body.oauth_query) throw ctx.redirect('/account');

					return ctx.json({ userId: user.id });
				},
			),
		},
		id: 'test-sign-in',
	} satisfies BetterAuthPlugin;
}
/* oxlint-enable explicit-function-return-type */
