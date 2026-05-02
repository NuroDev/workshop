import { and, eq, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { db } from '~/worker/db';
import { agents, tickets } from '~/worker/db/schema';
import { requireOperator } from '~/worker/lib/auth/middleware';

export const agentsRouter = new Hono<{ Bindings: Env }>();

agentsRouter.use('*', requireOperator);

agentsRouter.get('/', async (c) => {
	const inFlightExpr = sql<number>`COALESCE(SUM(CASE WHEN ${tickets.status} IN ('backlog','in_progress') THEN 1 ELSE 0 END), 0)`;
	const awaitingExpr = sql<number>`COALESCE(SUM(CASE WHEN ${tickets.status} = 'awaiting_approval' THEN 1 ELSE 0 END), 0)`;

	const rows = await db.client
		.select({
			awaitingApprovalCount: awaitingExpr,
			id: agents.id,
			inFlightCount: inFlightExpr,
			model: agents.model,
			name: agents.name,
			parentAgentId: agents.parentAgentId,
			persona: agents.persona,
			role: agents.role,
		})
		.from(agents)
		.leftJoin(
			tickets,
			and(eq(tickets.assigneeAgentId, agents.id), isNull(agents.deletedAt)),
		)
		.where(isNull(agents.deletedAt))
		.groupBy(agents.id)
		.all();

	return c.json({ agents: rows });
});
