import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { env } from 'cloudflare:workers';
import { nanoid } from 'nanoid';
import { db } from '~/worker/db';
import { ID_PREFIXES } from '~/worker/lib/id-prefixes';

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
		// Pod is operator-only; passkeys are the only accepted credential.
		emailAndPassword: { enabled: false },
		plugins: [
			passkey({
				origin: null,
				rpID: hostname,
				rpName: 'pod',
			}),
		],
		secret: env.BETTER_AUTH_SECRET,
		trustedOrigins: hostname === 'localhost' ? ['http://localhost:*'] : [baseURL],
	});
}
