import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { AGENT_TEMPLATES } from '~/agents/templates';
import { db } from '~/db';
import { agents, auditLog, budgets, tickets } from '~/db/schema';
import { getAuth } from '~/lib/auth/server';
import { ID_PREFIXES } from '~/lib/id-prefixes';
import type { AgentDetail, AgentRoleString, AgentSummary } from '~/types';

async function requireOperator() {
	const session = await getAuth().api.getSession({ headers: getRequestHeaders() });
	if (!session) throw new Error('Unauthorized');
	return session;
}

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

const CreateAgentSchema = z.object({
	model: z.string().optional(),
	name: z.string().min(1).max(60).optional(),
	parentAgentId: z.string().nullish(),
	persona: z.string().optional(),
	role: z.enum([
		'ceo',
		'coo',
		'cto',
		'cmo',
		'cfo',
		'product',
		'engineer',
		'designer',
		'sales',
		'operations',
		'support',
		'finance',
		'people',
		'data',
		'legal',
	]),
});

/**
 * Spawns a new agent from a role template. The template provides defaults
 * for name / model / persona; the operator can override any of them at
 * creation time. A default $10 monthly budget is attached so the budget
 * gate has something to check against.
 */
export const createAgent = createServerFn({ method: 'POST' })
	.inputValidator((input: unknown) => CreateAgentSchema.parse(input))
	.handler(async ({ data }): Promise<{ agentId: string }> => {
		await requireOperator();

		const template = AGENT_TEMPLATES[data.role as AgentRoleString];
		const agentId = `${ID_PREFIXES.agent}_${nanoid()}`;

		await db.client.insert(agents).values({
			id: agentId,
			model: data.model ?? template.defaultModel,
			name: data.name ?? template.defaultName,
			parentAgentId: data.parentAgentId ?? null,
			persona: data.persona ?? template.persona,
			role: data.role,
		});

		// Attach a default budget so callLLM has something to enforce against.
		await db.client.insert(budgets).values({
			agentId,
			currentPeriodSpentCents: 0,
			monthlyLimitCents: 1000,
			periodStart: new Date(),
		});

		return { agentId };
	});

/**
 * Soft-deletes an agent (sets `deleted_at`). Open tickets stay in D1 but
 * the agent is hidden from the canvas + drawer. Children of the deleted
 * agent are reparented to null (so they remain visible at the root rather
 * than disappearing along with the parent).
 */
export const deleteAgent = createServerFn({ method: 'POST' })
	.inputValidator((id: string) => z.string().min(1).parse(id))
	.handler(async ({ data: id }): Promise<{ deleted: true }> => {
		await requireOperator();

		await db.client
			.update(agents)
			.set({ deletedAt: new Date() })
			.where(eq(agents.id, id));

		// Re-parent any children to root so they don't vanish with their parent.
		await db.client
			.update(agents)
			.set({ parentAgentId: null })
			.where(eq(agents.parentAgentId, id));

		return { deleted: true };
	});

const UpdateAgentSchema = z.object({
	id: z.string().min(1),
	model: z.string().min(1).optional(),
	name: z.string().min(1).max(60).optional(),
	persona: z.string().optional(),
});

/**
 * Patch an agent's mutable fields. All fields except `id` are optional —
 * pass only what you want to change. Used by the drawer's model picker
 * today; will back the persona / name editors when those land.
 */
export const updateAgent = createServerFn({ method: 'POST' })
	.inputValidator((input: unknown) => UpdateAgentSchema.parse(input))
	.handler(async ({ data }): Promise<{ ok: true }> => {
		await requireOperator();

		const updates: { model?: string; name?: string; persona?: string } = {};
		if (data.model !== undefined) updates.model = data.model;
		if (data.name !== undefined) updates.name = data.name;
		if (data.persona !== undefined) updates.persona = data.persona;

		if (Object.keys(updates).length === 0) return { ok: true };

		await db.client.update(agents).set(updates).where(eq(agents.id, data.id));
		return { ok: true };
	});

const SetParentSchema = z.object({
	childId: z.string().min(1),
	parentId: z.string().min(1).nullable(),
});

/**
 * Sets `agents.parent_agent_id` for a child. Used when the operator
 * connects two cards on the canvas. Refuses to create a cycle (where the
 * proposed parent is itself a descendant of the child).
 */
export const setAgentParent = createServerFn({ method: 'POST' })
	.inputValidator((input: unknown) => SetParentSchema.parse(input))
	.handler(async ({ data }): Promise<{ ok: true }> => {
		await requireOperator();

		if (data.parentId === data.childId) {
			throw new Error('An agent cannot report to itself');
		}

		if (data.parentId !== null) {
			// Walk up from proposed parent — if we hit the child, this would create a cycle.
			let cursor: string | null = data.parentId;
			const seen = new Set<string>();
			while (cursor !== null) {
				if (cursor === data.childId) {
					throw new Error('That connection would create a reporting cycle');
				}
				if (seen.has(cursor)) break;
				seen.add(cursor);
				const parent = await db.client
					.select({ parentAgentId: agents.parentAgentId })
					.from(agents)
					.where(eq(agents.id, cursor))
					.get();
				cursor = parent?.parentAgentId ?? null;
			}
		}

		await db.client
			.update(agents)
			.set({ parentAgentId: data.parentId })
			.where(eq(agents.id, data.childId));

		return { ok: true };
	});
