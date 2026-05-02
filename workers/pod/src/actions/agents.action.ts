import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '~/db';
import { agents, auditLog, budgets, tickets } from '~/db/schema';
import { getAuth } from '~/lib/auth/server';
import type { AgentDetail, AgentSummary } from '~/types';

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

		const agentIds = rows.map((r) => r.id);
		const recentTaskRows =
			agentIds.length === 0
				? []
				: await db.client
						.select({
							assigneeAgentId: tickets.assigneeAgentId,
							id: tickets.id,
							status: tickets.status,
							title: tickets.title,
							updatedAt: tickets.updatedAt,
						})
						.from(tickets)
						.where(
							and(
								inArray(tickets.assigneeAgentId, agentIds),
								inArray(tickets.status, [
									'backlog',
									'in_progress',
									'awaiting_approval',
								]),
							),
						)
						.orderBy(desc(tickets.updatedAt))
						.all();

		const tasksByAgent = new Map<
			string,
			Array<{
				id: string;
				status: (typeof recentTaskRows)[number]['status'];
				title: string;
			}>
		>();
		for (const row of recentTaskRows) {
			const list = tasksByAgent.get(row.assigneeAgentId) ?? [];
			if (list.length < 5) {
				list.push({ id: row.id, status: row.status, title: row.title });
				tasksByAgent.set(row.assigneeAgentId, list);
			}
		}

		return rows.map((row) => ({
			...row,
			isPaused: Boolean(row.isPaused),
			recentTasks: tasksByAgent.get(row.id) ?? [],
			role: row.role as AgentSummary['role'],
		}));
	},
);

/** Detail view: agent row + open tickets + recent audit log + budget. */
export const getAgentDetail = createServerFn({ method: 'GET' })
	.inputValidator((id: string) => id)
	.handler(async ({ data: id }): Promise<AgentDetail> => {
		const session = await getAuth().api.getSession({ headers: getRequestHeaders() });
		if (!session) throw new Error('Unauthorized');

		const agent = await db.client
			.select()
			.from(agents)
			.where(and(eq(agents.id, id), isNull(agents.deletedAt)))
			.get();
		if (!agent) throw new Error('not_found');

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

		return {
			agent: {
				createdAt: agent.createdAt.getTime(),
				id: agent.id,
				model: agent.model,
				name: agent.name,
				parentAgentId: agent.parentAgentId,
				persona: agent.persona,
				role: agent.role as AgentDetail['agent']['role'],
			},
			audit: recentAudit.map((a) => ({
				action: a.action,
				agentId: a.agentId,
				costCents: a.costCents,
				createdAt: a.createdAt.getTime(),
				id: a.id,
				model: a.model,
				ticketId: a.ticketId,
				tokensIn: a.tokensIn,
				tokensOut: a.tokensOut,
			})),
			budget: budgetRow
				? {
						currentPeriodSpentCents: budgetRow.currentPeriodSpentCents,
						monthlyLimitCents: budgetRow.monthlyLimitCents,
						periodStart: budgetRow.periodStart.getTime(),
					}
				: null,
			openTickets: openTickets.map((t) => ({
				assigneeAgentId: t.assigneeAgentId,
				body: t.body,
				createdAt: t.createdAt.getTime(),
				createdBy: t.createdBy,
				id: t.id,
				parentTicketId: t.parentTicketId,
				status: t.status,
				title: t.title,
				updatedAt: t.updatedAt.getTime(),
			})),
		};
	});
