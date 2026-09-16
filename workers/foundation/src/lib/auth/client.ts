import { passkeyClient } from '@better-auth/passkey/client';
import { twoFactorClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({
	plugins: [
		passkeyClient(),
		twoFactorClient({
			twoFactorPage: '/two-factor',
		}),
	],
});

export const {
	deleteUser,
	passkey: passkeyActions,
	signIn,
	signUp,
	twoFactor: twoFactorActions,
	useListPasskeys,
	useSession,
} = authClient;

/** Signs out the current user and resets their accent color. */
export async function signOut(): Promise<void> {
	await authClient.signOut();
	document.cookie = 'accent-color=; Max-Age=0; Path=/; SameSite=Lax';
}
