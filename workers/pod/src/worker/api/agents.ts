import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { db } from '~/worker/db';
import { agents, auditLog, budgets, tickets } from '~/worker/db/schema';
import { requireOperator } from '~/worker/lib/auth/middleware';

export const agentsRouter = new Hono<{ Bindings: Env }>();

agentsRouter.use('*', requireOperator);

agentsRouter
	.get('/:id', async (c) => {
		const id = c.req.param('id');
		const agent = await db.client
			.select()
			.from(agents)
			.where(and(eq(agents.id, id), isNull(agents.deletedAt)))
			.get();
		if (!agent) return c.json({ error: 'not_found' }, 404);

		const [openTickets, recentAudit, budgetRow] = await Promise.all([
			db.client
				.select()
				.from(tickets)
				.where(
					and(
						eq(tickets.assigneeAgentId, id),
						inArray(tickets.status, [
							'backlog',
							'in_progress',
							'awaiting_approval',
						]),
					),
				)
				.orderBy(desc(tickets.updatedAt))
				.all(),
			db.client
				.select()
				.from(auditLog)
				.where(eq(auditLog.agentId, id))
				.orderBy(desc(auditLog.createdAt))
				.limit(20)
				.all(),
			db.client.select().from(budgets).where(eq(budgets.agentId, id)).get(),
		]);

		return c.json({
			agent,
			audit: recentAudit,
			budget: budgetRow ?? null,
			openTickets,
		});
	})
	.get('/', async (c) => {
		const inFlightExpr = sql<number>`COALESCE(SUM(CASE WHEN ${tickets.status} IN ('backlog','in_progress') THEN 1 ELSE 0 END), 0)`;
		const awaitingExpr = sql<number>`COALESCE(SUM(CASE WHEN ${tickets.status} = 'awaiting_approval' THEN 1 ELSE 0 END), 0)`;

		const isPausedExpr = sql<number>`CASE
			WHEN ${budgets.monthlyLimitCents} IS NULL THEN 0
			WHEN ${budgets.currentPeriodSpentCents} >= ${budgets.monthlyLimitCents} THEN 1
			ELSE 0
		END`;

		const rows = await db.client
			.select({
				awaitingApprovalCount: awaitingExpr,
				budgetLimitCents: budgets.monthlyLimitCents,
				budgetSpentCents: budgets.currentPeriodSpentCents,
				id: agents.id,
				inFlightCount: inFlightExpr,
				isPaused: isPausedExpr,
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
			.leftJoin(budgets, eq(budgets.agentId, agents.id))
			.where(isNull(agents.deletedAt))
			.groupBy(agents.id)
			.all();

		return c.json({
			agents: rows.map((row) => ({
				...row,
				isPaused: Boolean(row.isPaused),
			})),
		});
	});
