import { createFileRoute } from '@tanstack/react-router';
import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { db } from '~/db';
import { agents, tickets } from '~/db/schema';
import { requireOperator } from '~/lib/auth/require-operator';
import { ID_PREFIXES } from '~/lib/id-prefixes';

const CreateTicketSchema = z.object({
	assigneeAgentId: z.string().min(1),
	body: z.string().default(''),
	parentTicketId: z.string().nullish(),
	title: z.string().min(1).max(200),
});

export const Route = createFileRoute('/api/tickets')({
	server: {
		handlers: {
			GET: async () => {
				const auth = await requireOperator();
				if (!auth.ok) return auth.response;
				const rows = await db.client.select().from(tickets).all();
				return Response.json({ tickets: rows });
			},
			POST: async ({ request }) => {
				const auth = await requireOperator();
				if (!auth.ok) return auth.response;

				const parse = CreateTicketSchema.safeParse(
					await request.json().catch(() => ({})),
				);
				if (!parse.success) {
					return Response.json(
						{ error: 'invalid_payload', issues: parse.error.issues },
						{ status: 400 },
					);
				}

				const ticketId = `${ID_PREFIXES.ticket}_${nanoid()}`;

				const assignee = await db.client
					.select()
					.from(agents)
					.where(eq(agents.id, parse.data.assigneeAgentId))
					.get();
				if (!assignee)
					return Response.json({ error: 'unknown_assignee' }, { status: 404 });

				await db.client.insert(tickets).values({
					assigneeAgentId: parse.data.assigneeAgentId,
					body: parse.data.body,
					createdBy: auth.operator.userId,
					id: ticketId,
					parentTicketId: parse.data.parentTicketId ?? null,
					title: parse.data.title,
				});

				await env.TASK_WORKFLOW.create({
					id: `task-${ticketId}`,
					params: { agentId: parse.data.assigneeAgentId, ticketId },
				});

				return Response.json({ ticketId }, { status: 201 });
			},
		},
	},
});
