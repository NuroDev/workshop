import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	CreateNotificationSchema,
	ListNotificationsQuerySchema,
	NotificationIdParamSchema,
} from '@pt-pro-hub/validators/notification';
import { Result } from 'better-result';
import { and, desc, eq, isNull, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { notifications } from '~/db/schema';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const notificationsRoute = new OpenAPIHono<Context>({ defaultHook })
	// GET /notifications — list notifications for current user
	.openapi(
		createRoute({
			method: 'get',
			path: '/notifications',
			request: { query: ListNotificationsQuerySchema },
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(z.any()),
								error: z.null(),
								unreadCount: z.number(),
							}),
						},
					},
					description: 'Successful Response',
				},
			},
			tags: [RouteTag.NOTIFICATIONS],
		}),
		async (c) => {
			const { limit, unreadOnly } = c.req.valid('query');
			const userId = c.var.user?.id ?? 'system';

			const conditions: Array<SQLWrapper> = [eq(notifications.userId, userId)];
			if (unreadOnly) {
				conditions.push(isNull(notifications.readAt));
			}

			const rows = await c.var.tenantDb
				.select()
				.from(notifications)
				.where(and(...conditions))
				.orderBy(desc(notifications.createdAt))
				.limit(limit)
				.all();

			// Count unread
			const allUnread = await c.var.tenantDb
				.select({ id: notifications.id })
				.from(notifications)
				.where(
					and(eq(notifications.userId, userId), isNull(notifications.readAt)),
				)
				.all();

			return c.json(
				{
					data: rows,
					error: null,
					unreadCount: allUnread.length,
				},
				200,
			);
		},
	)

	// POST /notifications — create a notification (internal use)
	.openapi(
		createRoute({
			method: 'post',
			path: '/notifications',
			request: {
				body: {
					content: {
						'application/json': {
							schema: CreateNotificationSchema,
						},
					},
				},
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.any(),
								error: z.null(),
							}),
						},
					},
					description: 'Notification Created',
				},
				500: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.NOTIFICATIONS],
		}),
		async (c) => {
			const body = c.req.valid('json');

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(notifications)
					.values({
						...body,
						createdAt: new Date(),
						id: generateId('message'),
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{
						data: null,
						error: {
							message: 'Failed to create notification',
						},
					},
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	// PATCH /notifications/:id/read — mark notification as read
	.openapi(
		createRoute({
			method: 'patch',
			path: '/notifications/{id}/read',
			request: { params: NotificationIdParamSchema },
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.any(),
								error: z.null(),
							}),
						},
					},
					description: 'Notification Marked as Read',
				},
				404: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Notification Not Found',
				},
			},
			tags: [RouteTag.NOTIFICATIONS],
		}),
		async (c) => {
			const { id } = c.req.valid('param');

			const result = await c.var.tenantDb
				.update(notifications)
				.set({ readAt: new Date() })
				.where(eq(notifications.id, id))
				.returning()
				.get();

			if (!result) {
				return c.json(
					{
						data: null,
						error: { message: 'Notification not found' },
					},
					404,
				);
			}

			return c.json({ data: result, error: null }, 200);
		},
	)

	// POST /notifications/read-all — mark all notifications as read
	.openapi(
		createRoute({
			method: 'post',
			path: '/notifications/read-all',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.object({ count: z.number() }),
								error: z.null(),
							}),
						},
					},
					description: 'All Notifications Marked as Read',
				},
			},
			tags: [RouteTag.NOTIFICATIONS],
		}),
		async (c) => {
			const userId = c.var.user?.id ?? 'system';

			// Count unread first, then update
			const unread = await c.var.tenantDb
				.select({ id: notifications.id })
				.from(notifications)
				.where(
					and(eq(notifications.userId, userId), isNull(notifications.readAt)),
				)
				.all();

			if (unread.length > 0) {
				await c.var.tenantDb
					.update(notifications)
					.set({ readAt: new Date() })
					.where(
						and(
							eq(notifications.userId, userId),
							isNull(notifications.readAt),
						),
					)
					.run();
			}

			return c.json(
				{
					data: { count: unread.length },
					error: null,
				},
				200,
			);
		},
	);
