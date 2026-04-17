import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { db } from '~/db';
import { type CheckoutProfile, checkoutProfiles } from '~/db/schema';
import { type ProfilePublic, ProfilePublicSchema } from '~/db/zod';
import { accessAuth } from '~/middleware/access';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';

const middleware = [accessAuth()];

const PatchProfileSchema = z.object({ label: z.string().min(1) });

const NotFoundSchema = z.object({
	data: z.null(),
	error: z.object({ message: z.string() }),
});

const toPublic = (row: CheckoutProfile): ProfilePublic => ({
	cardBrand: row.cardBrand,
	cardLast4: row.cardLast4,
	createdAt: row.createdAt,
	hasCard: row.cardCiphertext !== null,
	hasShippingAddress: row.shippingAddressCiphertext !== null,
	hasSiteCredentials: row.siteCredentialsCiphertext !== null,
	id: row.id,
	label: row.label,
	shippingName: row.shippingName,
	updatedAt: row.updatedAt,
});

const patchProfileRoute = createRoute({
	description: 'Rename a profile',
	method: 'patch',
	middleware,
	path: '/api/profiles/{id}',
	request: {
		body: { content: { 'application/json': { schema: PatchProfileSchema } } },
		params: z.object({ id: z.string() }),
	},
	responses: {
		200: {
			content: {
				'application/json': {
					schema: z.object({ data: ProfilePublicSchema, error: z.null() }),
				},
			},
			description: 'OK',
		},
		404: {
			content: { 'application/json': { schema: NotFoundSchema } },
			description: 'Not Found',
		},
	},
	tags: [RouteTag.PROFILES],
});

const deleteProfileRoute = createRoute({
	description: 'Delete a checkout profile',
	method: 'delete',
	middleware,
	path: '/api/profiles/{id}',
	request: { params: z.object({ id: z.string() }) },
	responses: { 204: { description: 'No Content' } },
	tags: [RouteTag.PROFILES],
});

export const profileOpsRoute = new OpenAPIHono<Context>({ defaultHook })
	.openapi(patchProfileRoute, async (c) => {
		const { id } = c.req.valid('param');
		const { label } = c.req.valid('json');

		const [row] = await db
			.update(checkoutProfiles)
			.set({ label, updatedAt: Date.now() })
			.where(eq(checkoutProfiles.id, id))
			.returning();

		if (!row)
			return c.json({ data: null, error: { message: 'Profile not found' } }, 404);
		return c.json({ data: toPublic(row), error: null }, 200);
	})
	.openapi(deleteProfileRoute, async (c) => {
		const { id } = c.req.valid('param');
		await db.delete(checkoutProfiles).where(eq(checkoutProfiles.id, id));
		return c.body(null, 204);
	});
