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
	signOut,
	signUp,
	twoFactor: twoFactorActions,
	useListPasskeys,
	useSession,
} = authClient;
