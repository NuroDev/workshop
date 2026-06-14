import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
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
import { ID_PREFIXES } from '~/lib/id-prefixes';
import { deleteUserAvatars, deleteUserDataExports } from '~/lib/storage';

/* oxlint-disable explicit-function-return-type -- return type must stay inferred to preserve plugin-contributed endpoint types */
/**
 * Builds a configured better-auth instance bound to the current Worker env.
 *
 * @returns The better-auth instance, with the email/password, passkey,
 * two-factor, and TanStack Start cookie plugins wired up.
 */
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
		emailAndPassword: {
			enabled: true,
			requireEmailVerification: true,
			sendResetPassword: async ({ url, user }) => {
				await sendEmail({
					subject: 'Reset your password',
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
			twoFactor({
				issuer: 'Foundation',
			}),
			// Cookie integration must be last so cookies set by other plugins'
			// `hooks.after` (e.g. two-factor trust-device) are forwarded.
			tanstackStartCookies(),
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
					await Promise.all([
						deleteUserAvatars(user.id),
						deleteUserDataExports(user.id),
					]);
				},
				enabled: true,
			},
		},
	});
}
/* oxlint-enable explicit-function-return-type */
