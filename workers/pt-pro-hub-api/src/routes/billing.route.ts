import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	CreateCheckoutSchema,
	CreateConnectCheckoutSchema,
} from '@pt-pro-hub/validators/billing';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { RouteTag } from '~/constants';
import { tenants } from '~/db/control-plane-schema';
import { tenantSettings } from '~/db/schema';
import { adminAuth } from '~/middleware/admin-auth.middleware';
import { getStripe, PLATFORM_PLANS } from '~/lib/stripe';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';

// ──────────────────────────────────────────
// Platform billing (admin routes — PTs subscribing to our SaaS)
// ──────────────────────────────────────────

export const platformBillingRoute = new OpenAPIHono<Context>({ defaultHook })
	.use(adminAuth())

	// POST /admin/billing/checkout — create Stripe Checkout for PT plan subscription
	.openapi(
		createRoute({
			method: 'post',
			path: '/billing/checkout',
			request: {
				body: {
					content: {
						'application/json': { schema: CreateCheckoutSchema },
					},
				},
				query: z.object({
					tenantId: z.string().min(1),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.object({ url: z.string() }),
								error: z.null(),
							}),
						},
					},
					description: 'Checkout URL',
				},
				400: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Invalid Plan',
				},
				500: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.BILLING],
		}),
		async (c) => {
			const { plan, successUrl, cancelUrl } = c.req.valid('json');
			const { tenantId } = c.req.valid('query');
			const stripe = getStripe(c.env.STRIPE_SECRET_KEY);

			const planConfig =
				PLATFORM_PLANS[plan as keyof typeof PLATFORM_PLANS];
			if (!planConfig?.priceId) {
				return c.json(
					{
						data: null,
						error: {
							message:
								'Invalid plan or enterprise plan requires manual setup',
						},
					},
					400,
				);
			}

			// Get or create Stripe customer for this tenant
			const tenant = await c.var.controlPlaneDb
				.select()
				.from(tenants)
				.where(eq(tenants.id, tenantId))
				.get();

			if (!tenant) {
				return c.json(
					{ data: null, error: { message: 'Tenant not found' } },
					400,
				);
			}

			let customerId = tenant.stripeCustomerId;
			if (!customerId) {
				const customer = await stripe.customers.create({
					email: tenant.ownerEmail,
					metadata: { tenantId: tenant.id },
					name: tenant.name,
				});
				customerId = customer.id;

				await c.var.controlPlaneDb
					.update(tenants)
					.set({
						stripeCustomerId: customerId,
						updatedAt: new Date(),
					})
					.where(eq(tenants.id, tenantId))
					.run();
			}

			const session = await stripe.checkout.sessions.create({
				cancel_url:
					cancelUrl ?? 'https://ptprohub.com/billing?cancelled=true',
				customer: customerId,
				line_items: [
					{ price: planConfig.priceId, quantity: 1 },
				],
				metadata: { plan, tenantId },
				mode: 'subscription',
				success_url:
					successUrl ?? 'https://ptprohub.com/billing?success=true',
			});

			return c.json(
				{ data: { url: session.url ?? '' }, error: null },
				200,
			);
		},
	)

	// POST /admin/billing/webhook — handle Stripe subscription events
	.openapi(
		createRoute({
			method: 'post',
			path: '/billing/webhook',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.object({ received: z.boolean() }),
								error: z.null(),
							}),
						},
					},
					description: 'Webhook Processed',
				},
				400: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Invalid Webhook',
				},
			},
			tags: [RouteTag.BILLING],
		}),
		async (c) => {
			const stripe = getStripe(c.env.STRIPE_SECRET_KEY);
			const body = await c.req.text();
			const signature = c.req.header('stripe-signature') ?? '';

			let event;
			try {
				event = await stripe.webhooks.constructEventAsync(
					body,
					signature,
					c.env.STRIPE_WEBHOOK_SECRET,
				);
			} catch {
				return c.json(
					{
						data: null,
						error: { message: 'Invalid webhook signature' },
					},
					400,
				);
			}

			switch (event.type) {
				case 'checkout.session.completed': {
					const session = event.data
						.object as unknown as Record<string, unknown>;
					const metadata = session.metadata as Record<
						string,
						string
					>;
					const tenantId = metadata?.tenantId;
					const plan = metadata?.plan;

					if (tenantId && plan) {
						const subscriptionId =
							typeof session.subscription === 'string'
								? session.subscription
								: null;

						await c.var.controlPlaneDb
							.update(tenants)
							.set({
								plan: plan as 'starter' | 'pro',
								stripeSubscriptionId: subscriptionId,
								updatedAt: new Date(),
							})
							.where(eq(tenants.id, tenantId))
							.run();
					}
					break;
				}

				case 'customer.subscription.deleted': {
					const subscription = event.data
						.object as unknown as Record<string, unknown>;
					const subscriptionId =
						typeof subscription.id === 'string'
							? subscription.id
							: null;

					if (subscriptionId) {
						// Downgrade to trial when subscription is cancelled
						await c.var.controlPlaneDb
							.update(tenants)
							.set({
								plan: 'trial',
								stripeSubscriptionId: null,
								updatedAt: new Date(),
							})
							.where(
								eq(
									tenants.stripeSubscriptionId,
									subscriptionId,
								),
							)
							.run();
					}
					break;
				}
			}

			return c.json(
				{ data: { received: true }, error: null },
				200,
			);
		},
	);

// ──────────────────────────────────────────
// Stripe Connect (tenant routes — PT billing their clients)
// ──────────────────────────────────────────

export const connectBillingRoute = new OpenAPIHono<Context>({ defaultHook })
	// GET /payments/stripe/connect — generate Stripe Connect onboarding link
	.openapi(
		createRoute({
			method: 'get',
			path: '/payments/stripe/connect',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.object({ url: z.string() }),
								error: z.null(),
							}),
						},
					},
					description: 'Connect Onboarding URL',
				},
				500: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.PAYMENTS],
		}),
		async (c) => {
			const stripe = getStripe(c.env.STRIPE_SECRET_KEY);
			const tenant = c.var.tenant;

			// Check if already connected
			const settings = await c.var.tenantDb
				.select()
				.from(tenantSettings)
				.get();

			if (settings?.stripeAccountId) {
				// Generate login link for existing account
				const loginLink = await stripe.accounts.createLoginLink(
					settings.stripeAccountId,
				);
				return c.json(
					{ data: { url: loginLink.url }, error: null },
					200,
				);
			}

			// Create new Connect account
			const account = await stripe.accounts.create({
				business_profile: {
					name: tenant.name,
				},
				email: tenant.ownerEmail,
				metadata: { tenantId: tenant.id },
				type: 'standard',
			});

			// Store account ID
			if (settings) {
				await c.var.tenantDb
					.update(tenantSettings)
					.set({
						stripeAccountId: account.id,
						updatedAt: new Date(),
					})
					.where(eq(tenantSettings.id, settings.id))
					.run();
			}

			// Generate onboarding link
			const accountLink = await stripe.accountLinks.create({
				account: account.id,
				refresh_url: `https://${tenant.slug}.ptprohub.com/settings`,
				return_url: `https://${tenant.slug}.ptprohub.com/settings?stripe=connected`,
				type: 'account_onboarding',
			});

			return c.json(
				{ data: { url: accountLink.url }, error: null },
				200,
			);
		},
	)

	// POST /payments/stripe/checkout — create checkout session on connected account
	.openapi(
		createRoute({
			method: 'post',
			path: '/payments/stripe/checkout',
			request: {
				body: {
					content: {
						'application/json': {
							schema: CreateConnectCheckoutSchema,
						},
					},
				},
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.object({ url: z.string() }),
								error: z.null(),
							}),
						},
					},
					description: 'Checkout URL',
				},
				400: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Stripe Not Connected',
				},
				500: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.PAYMENTS],
		}),
		async (c) => {
			const body = c.req.valid('json');
			const stripe = getStripe(c.env.STRIPE_SECRET_KEY);
			const tenant = c.var.tenant;

			// Get connected account ID
			const settings = await c.var.tenantDb
				.select()
				.from(tenantSettings)
				.get();

			if (!settings?.stripeAccountId) {
				return c.json(
					{
						data: null,
						error: {
							message:
								'Stripe account not connected. Visit /payments/stripe/connect first.',
						},
					},
					400,
				);
			}

			const session = await stripe.checkout.sessions.create(
				{
					cancel_url:
						body.cancelUrl ??
						`https://${tenant.slug}.ptprohub.com/payments`,
					line_items: [
						{
							price_data: {
								currency: body.currency,
								product_data: {
									name:
										body.description ??
										'PT Session Payment',
								},
								unit_amount: body.amount,
							},
							quantity: 1,
						},
					],
					metadata: {
						clientId: body.clientId,
						paymentPlanId: body.paymentPlanId ?? '',
						tenantId: tenant.id,
					},
					mode: 'payment',
					success_url:
						body.successUrl ??
						`https://${tenant.slug}.ptprohub.com/payments?success=true`,
				},
				{
					stripeAccount: settings.stripeAccountId,
				},
			);

			return c.json(
				{ data: { url: session.url ?? '' }, error: null },
				200,
			);
		},
	);
