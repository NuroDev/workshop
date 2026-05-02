import { getRequestHeaders } from '@tanstack/react-start/server';
import { getAuth } from '~/lib/auth/server';

export interface OperatorSession {
	sessionId: string;
	userId: string;
}

/**
 * Returns the operator's session if signed in, otherwise responds 401.
 * Server route handlers should `return` the response on the err branch and
 * proceed with the value on the ok branch.
 */
export async function requireOperator(): Promise<
	{ ok: true; operator: OperatorSession } | { ok: false; response: Response }
> {
	const session = await getAuth().api.getSession({ headers: getRequestHeaders() });
	if (!session) {
		return {
			ok: false,
			response: Response.json({ error: 'unauthenticated' }, { status: 401 }),
		};
	}
	return {
		ok: true,
		operator: { sessionId: session.session.id, userId: session.user.id },
	};
}
