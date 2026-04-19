import { passkey } from '@better-auth/passkey';
import { betterAuth, type ModelNames } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { twoFactor } from 'better-auth/plugins';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { env } from 'cloudflare:workers';
import { nanoid } from 'nanoid';
import { db } from '~/db';
import { ChangeEmail } from '~/emails/change-email';
import { PasswordResetEmail } from '~/emails/password-reset';
import { VerifyEmail } from '~/emails/verify-email';
import { sendEmail } from '~/lib/email';
import { deleteUserAvatars } from '~/lib/storage';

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
			requireEmailVerification: true,
			sendResetPassword: async ({ url, user }) => {
				await sendEmail({
					subject: 'Reset your App Worker password',
					template: PasswordResetEmail({ email: user.email, url }),
					to: user.email,
				});
			},
		},
		emailVerification: {
			autoSignInAfterVerification: true,
			sendOnSignUp: true,
			sendVerificationEmail: async ({ url, user }) => {
				await sendEmail({
					subject: 'Verify your email address',
					template: VerifyEmail({ name: user.name, url }),
					to: user.email,
				});
			},
		},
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
		user: {
			changeEmail: {
				enabled: true,
				sendChangeEmailConfirmation: async ({ newEmail, url, user }) => {
					await sendEmail({
						subject: 'Confirm your new email address',
						template: ChangeEmail({
							newEmail,
							oldEmail: user.email,
							url,
						}),
						to: newEmail,
					});
				},
			},
			deleteUser: {
				beforeDelete: async (user) => {
					await deleteUserAvatars(user.id);
				},
				enabled: true,
			},
		},
	});
}
