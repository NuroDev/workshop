import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { db } from '~/db';
import { ticketComments, tickets } from '~/db/schema';
import { requireOperator } from '~/lib/auth/require-operator';
import { ID_PREFIXES } from '~/lib/id-prefixes';

const Body = z.object({ note: z.string().optional() });

export const Route = createFileRoute('/api/tickets/$id/reject')({
	server: {
		handlers: {
			POST: async ({ params, request }) => {
				const auth = await requireOperator();
				if (!auth.ok) return auth.response;

				const parse = Body.safeParse(await request.json().catch(() => ({})));
				if (!parse.success) {
					return Response.json(
						{ error: 'invalid_payload', issues: parse.error.issues },
						{ status: 400 },
					);
				}

				await db.client
					.update(tickets)
					.set({ status: 'rejected', updatedAt: new Date() })
					.where(eq(tickets.id, params.id));

				if (parse.data.note) {
					await db.client.insert(ticketComments).values({
						authorId: auth.operator.userId,
						authorType: 'operator',
						body: parse.data.note,
						id: `${ID_PREFIXES.ticketComment}_${nanoid()}`,
						ticketId: params.id,
					});
				}

				return Response.json({ status: 'rejected' });
			},
		},
	},
});
