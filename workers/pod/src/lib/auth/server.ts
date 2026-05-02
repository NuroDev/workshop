import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { env } from 'cloudflare:workers';
import { nanoid } from 'nanoid';
import { db } from '~/db';
import { ID_PREFIXES } from '~/lib/id-prefixes';

export function getAuth() {
	const baseURL = env.BETTER_AUTH_URL;
	const hostname = new URL(baseURL).hostname;

	return betterAuth({
		advanced: {
			database: {
				generateId: ({ model }) => {
					if (!(model in ID_PREFIXES)) return nanoid();
					const prefix = ID_PREFIXES[model as keyof typeof ID_PREFIXES];
					return `${prefix}_${nanoid()}`;
				},
			},
		},
		baseURL,
		database: drizzleAdapter(db.client, { provider: 'sqlite' }),
		// Email+password is enabled as a bootstrap path — Better Auth has no
		// `signUp.passkey()` flow, so the first sign-up has to create a user
		// row some other way before the operator can register a passkey. After
		// the first passkey is added, the operator can use that to sign in.
		emailAndPassword: {
			autoSignIn: true,
			enabled: true,
			requireEmailVerification: false,
		},
		plugins: [
			passkey({
				origin: null,
				rpID: hostname,
				rpName: 'pod',
			}),
			tanstackStartCookies(),
		],
		secret: env.BETTER_AUTH_SECRET,
		trustedOrigins: hostname === 'localhost' ? ['http://localhost:*'] : [baseURL],
	});
}
