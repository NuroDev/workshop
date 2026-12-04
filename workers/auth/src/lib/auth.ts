import { oauthProvider } from '@better-auth/oauth-provider';
import { passkey } from '@better-auth/passkey';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { jwt } from 'better-auth/plugins';

import {
	isTestSignInEnabled,
	type TestSignInEnv,
	testSignIn,
} from '#/lib/test-sign-in.ts';

/** Bindings the auth server reads. */
export interface AuthEnv extends TestSignInEnv {
	BETTER_AUTH_SECRET: string;
	DB: BetterAuthOptions['database'];
}

/** Scopes the provider grants. `offline_access` enables refresh tokens. */
export const SCOPES = ['openid', 'profile', 'email', 'offline_access'];

/* oxlint-disable explicit-function-return-type -- inferred so plugin endpoints stay typed */
/**
 * Builds the Better Auth options for an environment. Shared by the Worker and
 * by `auth.config.ts`, which the Better Auth CLI reads to generate migrations.
 *
 * @returns Options for `betterAuth()`.
 */
export function authOptions(env: AuthEnv) {
	const baseURL = env.BETTER_AUTH_URL;
	const { hostname, origin } = new URL(baseURL);

	return {
		basePath: '/api/auth',
		baseURL,
		database: env.DB,
		// OAuth clients get tokens from /oauth2/token, never the JWT plugin's /token.
		disabledPaths: ['/token'],
		plugins: [
			jwt({
				disableSettingJwtHeader: true,
				jwks: { keyPairConfig: { alg: 'RS256', modulusLength: 2048 } },
				jwt: { issuer: origin },
			}),
			oauthProvider({
				consentPage: '/consent',
				loginPage: '/sign-in',
				scopes: SCOPES,
			}),
			passkey({
				authenticatorSelection: {
					residentKey: 'required',
					userVerification: 'required',
				},
				origin,
				rpID: hostname,
				rpName: 'Workshop Auth',
			}),
			...(isTestSignInEnabled(env) ? [testSignIn()] : []),
		],
		secret: env.BETTER_AUTH_SECRET,
		trustedOrigins: [origin],
	} satisfies BetterAuthOptions;
}

/** The auth server for one environment. */
export type Auth = ReturnType<typeof createAuth>;

/**
 * Creates the Better Auth server for an environment.
 *
 * @returns The configured Better Auth instance.
 */
export function createAuth(env: AuthEnv) {
	return betterAuth(authOptions(env));
}
/* oxlint-enable explicit-function-return-type */
