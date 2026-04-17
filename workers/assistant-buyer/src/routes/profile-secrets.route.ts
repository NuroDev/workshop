import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { db } from '~/db';
import { type CheckoutProfile, checkoutProfiles } from '~/db/schema';
import { type ProfilePublic, ProfilePublicSchema } from '~/db/zod';
import { accessAuth } from '~/middleware/access';
import type { Context } from '~/types';
import { cardLast4, detectCardBrand, encrypt } from '~/utils/crypto';
import { defaultHook } from '~/utils/hono';

const middleware = [accessAuth()];

const ShippingAddressSchema = z.object({
	city: z.string().min(1),
	country: z.string().min(2),
	email: z.email().optional(),
	line1: z.string().min(1),
	line2: z.string().optional(),
	name: z.string().min(1),
	phone: z.string().optional(),
	postalCode: z.string().min(1),
	state: z.string().optional(),
});

const CardSchema = z.object({
	cvv: z.string().min(3).max(4),
	expiryMonth: z.number().int().min(1).max(12),
	expiryYear: z.number().int().min(2025).max(2099),
	name: z.string().min(1),
	number: z.string().min(12),
});

const SiteCredentialsSchema = z.object({
	imax: z.object({ email: z.email(), password: z.string().min(1) }).optional(),
	ticketmaster: z.object({ email: z.email(), password: z.string().min(1) }).optional(),
});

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

async function encryptJson(value: unknown, key: string) {
	const envelope = await encrypt(JSON.stringify(value), key);
	return { ciphertext: envelope.ciphertext, iv: envelope.iv };
}

const putCardRoute = createRoute({
	description: 'Replace the encrypted card on a profile',
	method: 'put',
	middleware,
	path: '/api/profiles/{id}/card',
	request: {
		body: { content: { 'application/json': { schema: CardSchema } } },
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

const putShippingRoute = createRoute({
	description: 'Replace the encrypted shipping address on a profile',
	method: 'put',
	middleware,
	path: '/api/profiles/{id}/shipping',
	request: {
		body: { content: { 'application/json': { schema: ShippingAddressSchema } } },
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

const putCredentialsRoute = createRoute({
	description: 'Replace the encrypted per-site logins on a profile',
	method: 'put',
	middleware,
	path: '/api/profiles/{id}/credentials',
	request: {
		body: { content: { 'application/json': { schema: SiteCredentialsSchema } } },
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

export const profileSecretsRoute = new OpenAPIHono<Context>({ defaultHook })
	.openapi(putCardRoute, async (c) => {
		const { id } = c.req.valid('param');
		const card = c.req.valid('json');
		const envelope = await encryptJson(card, c.env.ENCRYPTION_KEY);

		const [row] = await db
			.update(checkoutProfiles)
			.set({
				cardBrand: detectCardBrand(card.number),
				cardCiphertext: envelope.ciphertext,
				cardIv: envelope.iv,
				cardLast4: cardLast4(card.number),
				updatedAt: Date.now(),
			})
			.where(eq(checkoutProfiles.id, id))
			.returning();

		if (!row)
			return c.json({ data: null, error: { message: 'Profile not found' } }, 404);
		return c.json({ data: toPublic(row), error: null }, 200);
	})
	.openapi(putShippingRoute, async (c) => {
		const { id } = c.req.valid('param');
		const shipping = c.req.valid('json');
		const envelope = await encryptJson(shipping, c.env.ENCRYPTION_KEY);

		const [row] = await db
			.update(checkoutProfiles)
			.set({
				shippingAddressCiphertext: envelope.ciphertext,
				shippingAddressIv: envelope.iv,
				shippingName: shipping.name,
				updatedAt: Date.now(),
			})
			.where(eq(checkoutProfiles.id, id))
			.returning();

		if (!row)
			return c.json({ data: null, error: { message: 'Profile not found' } }, 404);
		return c.json({ data: toPublic(row), error: null }, 200);
	})
	.openapi(putCredentialsRoute, async (c) => {
		const { id } = c.req.valid('param');
		const creds = c.req.valid('json');
		const envelope = await encryptJson(creds, c.env.ENCRYPTION_KEY);

		const [row] = await db
			.update(checkoutProfiles)
			.set({
				siteCredentialsCiphertext: envelope.ciphertext,
				siteCredentialsIv: envelope.iv,
				updatedAt: Date.now(),
			})
			.where(eq(checkoutProfiles.id, id))
			.returning();

		if (!row)
			return c.json({ data: null, error: { message: 'Profile not found' } }, 404);
		return c.json({ data: toPublic(row), error: null }, 200);
	});
