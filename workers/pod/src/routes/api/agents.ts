import { createFileRoute } from '@tanstack/react-router';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '~/db';
import { agents, budgets, tickets } from '~/db/schema';
import { requireOperator } from '~/lib/auth/require-operator';

export const Route = createFileRoute('/api/agents')({
	server: {
		handlers: {
			GET: async () => {
				const auth = await requireOperator();
				if (!auth.ok) return auth.response;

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
						and(
							eq(tickets.assigneeAgentId, agents.id),
							isNull(agents.deletedAt),
						),
					)
					.leftJoin(budgets, eq(budgets.agentId, agents.id))
					.where(isNull(agents.deletedAt))
					.groupBy(agents.id)
					.all();

				return Response.json({
					agents: rows.map((row) => ({
						...row,
						isPaused: Boolean(row.isPaused),
					})),
				});
			},
		},
	},
});
