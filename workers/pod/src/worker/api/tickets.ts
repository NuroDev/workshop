import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { db } from '~/worker/db';
import { agents, ticketComments, tickets } from '~/worker/db/schema';
import { requireOperator } from '~/worker/lib/auth/middleware';
import { ID_PREFIXES } from '~/worker/lib/id-prefixes';

const CreateTicketSchema = z.object({
	assigneeAgentId: z.string().min(1),
	body: z.string().default(''),
	parentTicketId: z.string().nullish(),
	title: z.string().min(1).max(200),
});

const ApprovalSchema = z.object({
	note: z.string().optional(),
});

export const ticketsRouter = new Hono<{ Bindings: Env }>();

ticketsRouter.use('*', requireOperator);

ticketsRouter
	.get('/', async (c) => {
		const rows = await db.client.select().from(tickets).all();
		return c.json({ tickets: rows });
	})
	.get('/:id', async (c) => {
		const id = c.req.param('id');
		const ticket = await db.client
			.select()
			.from(tickets)
			.where(eq(tickets.id, id))
			.get();
		if (!ticket) return c.json({ error: 'not_found' }, 404);
		const comments = await db.client
			.select()
			.from(ticketComments)
			.where(eq(ticketComments.ticketId, id))
			.all();
		return c.json({ comments, ticket });
	})
	.post('/', async (c) => {
		const parse = CreateTicketSchema.safeParse(await c.req.json().catch(() => ({})));
		if (!parse.success) {
			return c.json({ error: 'invalid_payload', issues: parse.error.issues }, 400);
		}

		const operator = c.get('operator');
		const ticketId = `${ID_PREFIXES.ticket}_${nanoid()}`;

		const assignee = await db.client
			.select()
			.from(agents)
			.where(eq(agents.id, parse.data.assigneeAgentId))
			.get();
		if (!assignee) return c.json({ error: 'unknown_assignee' }, 404);

		await db.client.insert(tickets).values({
			assigneeAgentId: parse.data.assigneeAgentId,
			body: parse.data.body,
			createdBy: operator.userId,
			id: ticketId,
			parentTicketId: parse.data.parentTicketId ?? null,
			title: parse.data.title,
		});

		await c.env.TASK_WORKFLOW.create({
			id: `task-${ticketId}`,
			params: { agentId: parse.data.assigneeAgentId, ticketId },
		});

		return c.json({ ticketId }, 201);
	})
	.post('/:id/approve', async (c) => {
		const id = c.req.param('id');
		const parse = ApprovalSchema.safeParse(await c.req.json().catch(() => ({})));
		if (!parse.success) {
			return c.json({ error: 'invalid_payload', issues: parse.error.issues }, 400);
		}

		const operator = c.get('operator');
		await db.client
			.update(tickets)
			.set({ status: 'done', updatedAt: new Date() })
			.where(eq(tickets.id, id));

		if (parse.data.note) {
			await db.client.insert(ticketComments).values({
				authorId: operator.userId,
				authorType: 'operator',
				body: parse.data.note,
				id: `${ID_PREFIXES.ticketComment}_${nanoid()}`,
				ticketId: id,
			});
		}

		return c.json({ status: 'done' });
	})
	.post('/:id/reject', async (c) => {
		const id = c.req.param('id');
		const parse = ApprovalSchema.safeParse(await c.req.json().catch(() => ({})));
		if (!parse.success) {
			return c.json({ error: 'invalid_payload', issues: parse.error.issues }, 400);
		}

		const operator = c.get('operator');
		await db.client
			.update(tickets)
			.set({ status: 'rejected', updatedAt: new Date() })
			.where(eq(tickets.id, id));

		if (parse.data.note) {
			await db.client.insert(ticketComments).values({
				authorId: operator.userId,
				authorType: 'operator',
				body: parse.data.note,
				id: `${ID_PREFIXES.ticketComment}_${nanoid()}`,
				ticketId: id,
			});
		}

		return c.json({ status: 'rejected' });
	});
