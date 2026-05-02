import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '~/db';
import { agents, budgets, tickets } from '~/db/schema';
import { getAuth } from '~/lib/auth/server';
import type { AgentSummary } from '~/types';

/**
 * Server function returning the same payload as `GET /api/agents`. Used by
 * the route loader so the canvas SSR-renders with agent data already in
 * hand (no client-side "Loading agents…" flicker), and by `useAgents` for
 * its periodic refetches — the in-flight query and the loader prefetch
 * share the same cache key so first render is instant.
 */
export const listAgents = createServerFn({ method: 'GET' }).handler(
	async (): Promise<ReadonlyArray<AgentSummary>> => {
		const session = await getAuth().api.getSession({ headers: getRequestHeaders() });
		if (!session) throw new Error('Unauthorized');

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

		return rows.map((row) => ({
			...row,
			isPaused: Boolean(row.isPaused),
			role: row.role as AgentSummary['role'],
		}));
	},
);
