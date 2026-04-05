import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { twoFactor } from 'better-auth/plugins';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { env } from 'cloudflare:workers';
import { db } from '~/db';

export function getAuth() {
	const baseURL = env.BETTER_AUTH_URL;
	const hostname = new URL(baseURL).hostname;

	return betterAuth({
		baseURL,
		database: drizzleAdapter(db.client, { provider: 'sqlite' }),
		emailAndPassword: { enabled: true },
		plugins: [
			passkey({
				origin: null,
				rpID: hostname,
			}),
			tanstackStartCookies(),
			twoFactor({
				issuer: 'App Worker',
			}),
		],
		secret: env.BETTER_AUTH_SECRET,
		trustedOrigins: hostname === 'localhost' ? ['http://localhost:*'] : [baseURL],
	});
}
