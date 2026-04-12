import { OpenAPIHono } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';
import { cors } from 'hono/cors';
import { controlPlaneMiddleware } from '~/middleware/control-plane.middleware';
import { tenantMiddleware } from '~/middleware/tenant.middleware';
import { adminRoute } from '~/routes/admin.route';
import { connectBillingRoute, platformBillingRoute } from '~/routes/billing.route';
import {
	createClientRoute,
	deleteClientRoute,
	getClientRoute,
	listClientsRoute,
	updateClientRoute,
} from '~/routes/clients.route';
import {
	createExerciseRoute,
	deleteExerciseRoute,
	getExerciseRoute,
	listExercisesRoute,
	updateExerciseRoute,
} from '~/routes/exercises.route';
import { habitsRoute } from '~/routes/habits.route';
import { healthRoute } from '~/routes/health.route';
import { importRoute } from '~/routes/import.route';
import { messagesRoute } from '~/routes/messages.route';
import { notificationsRoute } from '~/routes/notifications.route';
import { nutritionRoute } from '~/routes/nutrition.route';
import { paymentsRoute } from '~/routes/payments.route';
import { progressRoute } from '~/routes/progress.route';
import {
	createSessionRoute,
	getSessionRoute,
	listSessionsRoute,
	updateSessionRoute,
} from '~/routes/sessions.route';
import { settingsRoute } from '~/routes/settings.route';
import { uploadsRoute } from '~/routes/uploads.route';
import {
	createWorkoutRoute,
	deleteWorkoutRoute,
	duplicateWorkoutRoute,
	getWorkoutRoute,
	listWorkoutsRoute,
	updateWorkoutRoute,
} from '~/routes/workouts.route';
import type { Context, ErrorResponse } from '~/types';
import { defaultHook } from '~/utils/hono';

export const app = new OpenAPIHono<Context>({ defaultHook })
	// Global middleware
	.use(
		cors({
			allowHeaders: ['Authorization', 'Content-Type', 'X-Tenant-Slug'],
			allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
			origin: '*',
		}),
	)
	.use(controlPlaneMiddleware())

	// Service
	.route('/', healthRoute)

	// Admin (no tenant middleware — uses admin API key)
	.route('/admin', adminRoute)
	.route('/admin', platformBillingRoute)

	// Tenant API v1
	.use('/v1/*', tenantMiddleware())

	// Clients
	.route('/v1', listClientsRoute)
	.route('/v1', getClientRoute)
	.route('/v1', createClientRoute)
	.route('/v1', updateClientRoute)
	.route('/v1', deleteClientRoute)
	.route('/v1', importRoute)

	// Exercises
	.route('/v1', listExercisesRoute)
	.route('/v1', getExerciseRoute)
	.route('/v1', createExerciseRoute)
	.route('/v1', updateExerciseRoute)
	.route('/v1', deleteExerciseRoute)

	// Workouts
	.route('/v1', listWorkoutsRoute)
	.route('/v1', getWorkoutRoute)
	.route('/v1', createWorkoutRoute)
	.route('/v1', updateWorkoutRoute)
	.route('/v1', deleteWorkoutRoute)
	.route('/v1', duplicateWorkoutRoute)

	// Sessions
	.route('/v1', listSessionsRoute)
	.route('/v1', getSessionRoute)
	.route('/v1', createSessionRoute)
	.route('/v1', updateSessionRoute)

	// Nutrition
	.route('/v1', nutritionRoute)

	// Progress
	.route('/v1', progressRoute)

	// Habits
	.route('/v1', habitsRoute)

	// Payments
	.route('/v1', paymentsRoute)
	.route('/v1', connectBillingRoute)

	// Messages
	.route('/v1', messagesRoute)

	// Notifications
	.route('/v1', notificationsRoute)

	// Settings
	.route('/v1', settingsRoute)

	// Uploads (file uploads to R2)
	.route('/v1', uploadsRoute)

	// OpenAPI
	.doc('/spec.json', (c) => ({
		info: {
			title: 'PT Pro Hub API',
			version: '1.0.0',
		},
		openapi: '3.1.0',
		security: [],
		servers: [
			{
				url: new URL(c.req.url).origin,
			},
		],
	}))
	.get(
		'/',
		Scalar<Context>({
			pageTitle: 'PT Pro Hub API',
			theme: 'saturn',
			title: 'PT Pro Hub API',
			url: '/spec.json',
		}),
	)

	.notFound((c) =>
		c.json<ErrorResponse>(
			{
				data: null,
				error: { message: 'Not Found' },
			},
			404,
		),
	);
