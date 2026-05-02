import { createMiddleware } from 'hono/factory';

import { getAuth } from './server';

export interface OperatorContext {
	sessionId: string;
	userId: string;
}

declare module 'hono' {
	interface ContextVariableMap {
		operator: OperatorContext;
	}
}

/**
 * Requires a valid Better Auth session on the request. Sets `operator` on the
 * Hono context so downstream handlers can read `c.get('operator').userId`
 * without round-tripping through Better Auth again.
 */
export const requireOperator = createMiddleware<{ Bindings: Env }>(async (c, next) => {
	const session = await getAuth().api.getSession({ headers: c.req.raw.headers });
	if (!session) return c.json({ error: 'unauthenticated' }, 401);

	c.set('operator', {
		sessionId: session.session.id,
		userId: session.user.id,
	});

	await next();
});
