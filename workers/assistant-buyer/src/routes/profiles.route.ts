import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { db } from '~/db';
import { type CheckoutProfile, checkoutProfiles } from '~/db/schema';
import { type ProfilePublic, ProfilePublicSchema } from '~/db/zod';
import { accessAuth } from '~/middleware/access';
import type { Context } from '~/types';
import { cardLast4, detectCardBrand, encrypt } from '~/utils/crypto';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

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

const CreateProfileSchema = z.object({
	card: CardSchema.optional(),
	label: z.string().min(1),
	shippingAddress: ShippingAddressSchema.optional(),
	siteCredentials: SiteCredentialsSchema.optional(),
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

const listProfilesRoute = createRoute({
	description: 'List all checkout profiles',
	method: 'get',
	middleware,
	path: '/api/profiles',
	responses: {
		200: {
			content: {
				'application/json': {
					schema: z.object({
						data: z.array(ProfilePublicSchema),
						error: z.null(),
					}),
				},
			},
			description: 'OK',
		},
	},
	tags: [RouteTag.PROFILES],
});

const createProfileRoute = createRoute({
	description: 'Create a checkout profile (card + shipping + credentials encrypted)',
	method: 'post',
	middleware,
	path: '/api/profiles',
	request: {
		body: { content: { 'application/json': { schema: CreateProfileSchema } } },
	},
	responses: {
		201: {
			content: {
				'application/json': {
					schema: z.object({ data: ProfilePublicSchema, error: z.null() }),
				},
			},
			description: 'Created',
		},
	},
	tags: [RouteTag.PROFILES],
});

export const profilesRoute = new OpenAPIHono<Context>({ defaultHook })
	.openapi(listProfilesRoute, async (c) => {
		const rows = await db.select().from(checkoutProfiles);
		return c.json({ data: rows.map(toPublic), error: null }, 200);
	})
	.openapi(createProfileRoute, async (c) => {
		const body = CreateProfileSchema.parse(await c.req.json());
		const key = c.env.ENCRYPTION_KEY;

		const shipping = body.shippingAddress
			? await encryptJson(body.shippingAddress, key)
			: null;
		const card = body.card ? await encryptJson(body.card, key) : null;
		const siteCreds = body.siteCredentials
			? await encryptJson(body.siteCredentials, key)
			: null;

		const [row] = await db
			.insert(checkoutProfiles)
			.values({
				cardBrand: body.card ? detectCardBrand(body.card.number) : null,
				cardCiphertext: card?.ciphertext ?? null,
				cardIv: card?.iv ?? null,
				cardLast4: body.card ? cardLast4(body.card.number) : null,
				id: generateId(),
				label: body.label,
				shippingAddressCiphertext: shipping?.ciphertext ?? null,
				shippingAddressIv: shipping?.iv ?? null,
				shippingName: body.shippingAddress?.name ?? null,
				siteCredentialsCiphertext: siteCreds?.ciphertext ?? null,
				siteCredentialsIv: siteCreds?.iv ?? null,
			})
			.returning();

		return c.json({ data: toPublic(row!), error: null }, 201);
	});
