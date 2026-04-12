import { passkey } from '@better-auth/passkey';
import type { ModelNames } from 'better-auth';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { twoFactor } from 'better-auth/plugins';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { env } from 'cloudflare:workers';
import { nanoid } from 'nanoid';
import { db } from '~/db';

const MODEL_ID_PREFIX_MAP = {
	account: 'acc',
	passkey: 'pk',
	'rate-limit': 'rl',
	session: 'ses',
	twoFactor: 'tf',
	user: 'usr',
	verification: 'ver',
} satisfies Partial<Record<ModelNames, string>>;

export function getAuth() {
	const baseURL = env.BETTER_AUTH_URL;
	const hostname = new URL(baseURL).hostname;

	return betterAuth({
		advanced: {
			database: {
				generateId: ({ model }) => {
					const id = nanoid();
					if (!(model in MODEL_ID_PREFIX_MAP)) return id;

					const prefix =
						MODEL_ID_PREFIX_MAP[model as keyof typeof MODEL_ID_PREFIX_MAP];
					return `${prefix}_${nanoid()}`;
				},
			},
		},
		baseURL,
		database: drizzleAdapter(db.client, { provider: 'sqlite' }),
		emailAndPassword: {
			enabled: true,
			sendResetPassword: async ({ url, user }) => {
				// TODO: Replace with email service
				console.log(`[Password Reset] User: ${user.email}, URL: ${url}`);
			},
		},
		plugins: [
			passkey({
				origin: null,
				rpID: hostname,
			}),
			tanstackStartCookies(),
			twoFactor({
				issuer: 'PT Pro Hub',
			}),
		],
		secret: env.BETTER_AUTH_SECRET,
		trustedOrigins: hostname === 'localhost' ? ['http://localhost:*'] : [baseURL],
	});
}
