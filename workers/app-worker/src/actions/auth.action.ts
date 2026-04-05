import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { getAuth } from '~/lib/auth/server';

export const getSession = createServerFn({ method: 'GET' }).handler(async () => {
	const headers = getRequestHeaders();
	const auth = getAuth();
	const session = await auth.api.getSession({ headers });
	return session;
});

export const ensureSession = createServerFn({ method: 'GET' }).handler(async () => {
	const headers = getRequestHeaders();
	const auth = getAuth();

	const session = await auth.api.getSession({ headers });
	if (!session) throw new Error('Unauthorized');

	return session;
});

export const listPasskeys = createServerFn({ method: 'GET' }).handler(async () => {
	const headers = getRequestHeaders();
	const auth = getAuth();

	const session = await auth.api.getSession({ headers });
	if (!session) return [];

	const passkeys = await auth.api.listPasskeys({ headers });
	return passkeys ?? [];
});

export const listSessions = createServerFn({ method: 'GET' }).handler(async () => {
	const headers = getRequestHeaders();
	const auth = getAuth();

	const session = await auth.api.getSession({ headers });
	if (!session)
		return {
			currentToken: null,
			sessions: [],
		};

	const sessions = await auth.api.listSessions({ headers });
	return {
		currentToken: session.session.token,
		sessions: sessions ?? [],
	};
});
