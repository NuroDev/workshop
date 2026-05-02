import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';
import { db } from '~/db';
import { ticketComments, tickets } from '~/db/schema';
import { requireOperator } from '~/lib/auth/require-operator';

export const Route = createFileRoute('/api/tickets/$id')({
	server: {
		handlers: {
			GET: async ({ params }) => {
				const auth = await requireOperator();
				if (!auth.ok) return auth.response;

				const ticket = await db.client
					.select()
					.from(tickets)
					.where(eq(tickets.id, params.id))
					.get();
				if (!ticket)
					return Response.json({ error: 'not_found' }, { status: 404 });

				const comments = await db.client
					.select()
					.from(ticketComments)
					.where(eq(ticketComments.ticketId, params.id))
					.all();

				return Response.json({ comments, ticket });
			},
		},
	},
});
