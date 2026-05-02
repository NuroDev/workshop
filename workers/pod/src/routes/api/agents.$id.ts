import { createFileRoute } from '@tanstack/react-router';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '~/db';
import { agents, auditLog, budgets, tickets } from '~/db/schema';
import { requireOperator } from '~/lib/auth/require-operator';

export const Route = createFileRoute('/api/agents/$id')({
	server: {
		handlers: {
			GET: async ({ params }) => {
				const auth = await requireOperator();
				if (!auth.ok) return auth.response;

				const id = params.id;
				const agent = await db.client
					.select()
					.from(agents)
					.where(and(eq(agents.id, id), isNull(agents.deletedAt)))
					.get();
				if (!agent) return Response.json({ error: 'not_found' }, { status: 404 });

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

				return Response.json({
					agent,
					audit: recentAudit,
					budget: budgetRow ?? null,
					openTickets,
				});
			},
		},
	},
});
