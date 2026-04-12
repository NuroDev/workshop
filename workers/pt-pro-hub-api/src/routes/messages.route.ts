import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	ConversationIdParamSchema,
	CreateConversationSchema,
	SendMessageSchema,
} from '@pt-pro-hub/validators/message';
import { Result } from 'better-result';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { conversationParticipants, conversations, messages } from '~/db/schema';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const messagesRoute = new OpenAPIHono<Context>({ defaultHook })
	// ── Conversations ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/messages/conversations',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({ data: z.array(z.any()), error: z.null() }),
						},
					},
					description: 'Successful Response',
				},
			},
			tags: [RouteTag.MESSAGES],
		}),
		async (c) => {
			const rows = await c.var.tenantDb.select().from(conversations).all();
			return c.json({ data: rows, error: null }, 200);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/messages/conversations',
			request: {
				body: {
					content: {
						'application/json': { schema: CreateConversationSchema },
					},
				},
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Conversation Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.MESSAGES],
		}),
		async (c) => {
			const { participantIds, ...convData } = c.req.valid('json');
			const convId = generateId('conversation');
			const now = new Date();

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(conversations)
					.values({
						...convData,
						createdAt: now,
						id: convId,
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{
						data: null,
						error: { message: 'Failed to create conversation' },
					},
					500,
				);
			}

			// Add participants
			for (const userId of participantIds) {
				await c.var.tenantDb
					.insert(conversationParticipants)
					.values({
						conversationId: convId,
						id: generateId('message'),
						joinedAt: now,
						userId,
					})
					.run();
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	// ── Messages ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/messages/conversations/{id}',
			request: { params: ConversationIdParamSchema },
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Successful Response',
				},
				404: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Conversation Not Found',
				},
			},
			tags: [RouteTag.MESSAGES],
		}),
		async (c) => {
			const { id } = c.req.valid('param');

			const conv = await c.var.tenantDb
				.select()
				.from(conversations)
				.where(eq(conversations.id, id))
				.get();

			if (!conv) {
				return c.json(
					{ data: null, error: { message: 'Conversation not found' } },
					404,
				);
			}

			const msgs = await c.var.tenantDb
				.select()
				.from(messages)
				.where(eq(messages.conversationId, id))
				.all();

			const participants = await c.var.tenantDb
				.select()
				.from(conversationParticipants)
				.where(eq(conversationParticipants.conversationId, id))
				.all();

			return c.json(
				{
					data: {
						...conv,
						messages: msgs,
						participants,
					},
					error: null,
				},
				200,
			);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/messages/conversations/{id}',
			request: {
				body: {
					content: { 'application/json': { schema: SendMessageSchema } },
				},
				params: ConversationIdParamSchema,
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Message Sent',
				},
				404: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Conversation Not Found',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.MESSAGES],
		}),
		async (c) => {
			const { id: conversationId } = c.req.valid('param');
			const { content } = c.req.valid('json');

			// Verify conversation exists
			const conv = await c.var.tenantDb
				.select({ id: conversations.id })
				.from(conversations)
				.where(eq(conversations.id, conversationId))
				.get();

			if (!conv) {
				return c.json(
					{ data: null, error: { message: 'Conversation not found' } },
					404,
				);
			}

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(messages)
					.values({
						content,
						conversationId,
						id: generateId('message'),
						senderId: c.var.user?.id ?? 'system',
						sentAt: new Date(),
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{ data: null, error: { message: 'Failed to send message' } },
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	);
