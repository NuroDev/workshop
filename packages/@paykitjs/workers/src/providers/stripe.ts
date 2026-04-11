import { Stripe } from 'stripe';
import { PayKitError } from '~/core/errors';
import type { NormalizedWebhookEvent } from '~/types/events';

import type { ProviderTestClock, StripeProviderConfig, StripeRuntime } from './provider';

type StripeInvoiceWithExtras = Stripe.Invoice & {
	payment_intent?: Stripe.PaymentIntent | string | null;
	subscription?: Stripe.Subscription | string | null;
};

type StripeSubscriptionWithExtras = Stripe.Subscription & {
	latest_invoice?: StripeInvoiceWithExtras | string | null;
};

function toDate(value?: number | null): Date | null {
	return typeof value === 'number' ? new Date(value * 1000) : null;
}

function getLatestPeriodEnd(sub: StripeSubscriptionWithExtras): number | null {
	const firstItem = sub.items.data[0];
	if (!firstItem) {
		return (sub as { current_period_end?: number | null }).current_period_end ?? null;
	}
	return sub.items.data.reduce(
		(latest, item) => Math.max(latest, item.current_period_end),
		firstItem.current_period_end,
	);
}

function getEarliestPeriodStart(sub: StripeSubscriptionWithExtras): number | null {
	const firstItem = sub.items.data[0];
	if (!firstItem) {
		return (
			(sub as { current_period_start?: number | null }).current_period_start ?? null
		);
	}
	return sub.items.data.reduce(
		(earliest, item) => Math.min(earliest, item.current_period_start),
		firstItem.current_period_start,
	);
}

function getStripeCustomerId(
	customer: Stripe.Customer | Stripe.DeletedCustomer | string | null,
): string | null {
	if (!customer) return null;
	return typeof customer === 'string' ? customer : customer.id;
}

function normalizeStripeInvoice(invoice: StripeInvoiceWithExtras) {
	return {
		currency: invoice.currency,
		hostedUrl: invoice.hosted_invoice_url,
		periodEndAt: toDate(invoice.period_end),
		periodStartAt: toDate(invoice.period_start),
		providerInvoiceId: invoice.id,
		status: invoice.status,
		totalAmount: invoice.total ?? 0,
	};
}

function normalizeStripeSubscription(sub: StripeSubscriptionWithExtras) {
	const firstItem = sub.items.data[0];
	const providerPriceId =
		typeof firstItem?.price === 'string' ? firstItem.price : firstItem?.price.id;
	const periodStart = getEarliestPeriodStart(sub);
	const periodEnd = getLatestPeriodEnd(sub);
	const cancelAt = (sub as { cancel_at?: number | null }).cancel_at;

	return {
		cancelAtPeriodEnd:
			sub.cancel_at_period_end || (cancelAt !== null && cancelAt > 0),
		canceledAt: toDate(sub.canceled_at),
		currentPeriodEndAt: toDate(periodEnd),
		currentPeriodStartAt: toDate(periodStart),
		endedAt: toDate(sub.ended_at),
		providerPriceId: providerPriceId ?? null,
		providerSubscriptionId: sub.id,
		providerSubscriptionScheduleId:
			(typeof sub.schedule === 'string' ? sub.schedule : sub.schedule?.id) ?? null,
		status: sub.status,
	};
}

function normalizeStripeTestClock(
	clock: Stripe.TestHelpers.TestClock,
): ProviderTestClock {
	return {
		frozenTime: new Date(clock.frozen_time * 1000),
		id: clock.id,
		name: clock.name ?? null,
		status: clock.status,
	};
}

function normalizeRequiredAction(paymentIntent?: Stripe.PaymentIntent | null) {
	const nextActionType = paymentIntent?.next_action?.type;
	if (!nextActionType) return null;
	return {
		clientSecret: paymentIntent.client_secret ?? undefined,
		paymentIntentId: paymentIntent.id,
		type: nextActionType,
	};
}

async function retrieveExpandedSubscription(
	client: Stripe,
	providerSubscriptionId: string,
): Promise<StripeSubscriptionWithExtras> {
	return (await client.subscriptions.retrieve(providerSubscriptionId, {
		expand: ['items.data.price', 'latest_invoice.payment_intent', 'schedule'],
	})) as StripeSubscriptionWithExtras;
}

function createStripeProvider(
	client: Stripe,
	options: StripeProviderConfig,
): StripeRuntime {
	const currency = options.currency ?? 'usd';

	return {
		async advanceTestClock(data) {
			if (!options.secretKey.startsWith('sk_test_')) {
				throw new PayKitError(
					'PROVIDER_ERROR',
					'Test key required for test clocks',
				);
			}

			await client.testHelpers.testClocks.advance(data.testClockId, {
				frozen_time: Math.floor(data.frozenTime.getTime() / 1000),
			});

			for (let i = 0; i < 60; i++) {
				const clock = await client.testHelpers.testClocks.retrieve(
					data.testClockId,
				);
				if (clock.status === 'ready') {
					return normalizeStripeTestClock(clock);
				}
				await new Promise((resolve) => {
					setTimeout(resolve, 2000);
				});
			}

			throw new Error(
				`Test clock ${data.testClockId} did not reach 'ready' status`,
			);
		},

		async attachPaymentMethod(data) {
			const session = await client.checkout.sessions.create({
				cancel_url: data.returnURL,
				client_reference_id: data.providerCustomerId,
				customer: data.providerCustomerId,
				mode: 'setup',
				success_url: data.returnURL,
			});

			if (!session.url) {
				throw new PayKitError('CHECKOUT_FAILED', 'No session URL returned');
			}

			return { url: session.url };
		},

		async cancelSubscription(data) {
			const currentSub = (await client.subscriptions.retrieve(
				data.providerSubscriptionId,
			)) as StripeSubscriptionWithExtras;

			// Release any attached schedule
			let scheduleId = data.providerSubscriptionScheduleId ?? null;
			if (!scheduleId) {
				scheduleId =
					typeof currentSub.schedule === 'string'
						? currentSub.schedule
						: (currentSub.schedule?.id ?? null);
			}
			if (scheduleId) {
				const schedule = await client.subscriptionSchedules.retrieve(scheduleId);
				if (schedule.status !== 'released' && schedule.status !== 'canceled') {
					await client.subscriptionSchedules.release(scheduleId);
				}
			}

			const updatedSub = (await client.subscriptions.update(
				data.providerSubscriptionId,
				{ cancel_at_period_end: true },
			)) as StripeSubscriptionWithExtras;

			return {
				paymentUrl: null,
				requiredAction: null,
				subscription: normalizeStripeSubscription(updatedSub),
			};
		},

		async createInvoice(data) {
			const stripeInvoice = await client.invoices.create({
				auto_advance: data.autoAdvance ?? true,
				collection_method: 'charge_automatically',
				currency,
				customer: data.providerCustomerId,
			});

			if (data.lines.length > 0) {
				await client.invoices.addLines(stripeInvoice.id, {
					lines: data.lines.map((line) => ({
						amount: line.amount,
						description: line.description,
					})),
				});
			}

			const finalized = await client.invoices.finalizeInvoice(stripeInvoice.id);
			return normalizeStripeInvoice(finalized);
		},

		async createPortalSession(data) {
			const session = await client.billingPortal.sessions.create({
				customer: data.providerCustomerId,
				return_url: data.returnUrl,
			});
			return { url: session.url };
		},

		async createSubscription(data) {
			const created = (await client.subscriptions.create({
				customer: data.providerCustomerId,
				expand: ['latest_invoice.payment_intent'],
				items: [{ price: data.providerPriceId }],
				payment_behavior: 'default_incomplete',
			})) as StripeSubscriptionWithExtras;

			const latestInvoice = created.latest_invoice;
			const inv =
				latestInvoice && typeof latestInvoice !== 'string'
					? normalizeStripeInvoice(latestInvoice)
					: null;
			const paymentIntent =
				latestInvoice && typeof latestInvoice !== 'string'
					? (latestInvoice.payment_intent as
							| Stripe.PaymentIntent
							| null
							| undefined)
					: null;

			return {
				invoice: inv,
				paymentUrl: null,
				requiredAction: normalizeRequiredAction(paymentIntent ?? null),
				subscription: normalizeStripeSubscription(created),
			};
		},

		async createSubscriptionCheckout(data) {
			const session = await client.checkout.sessions.create({
				cancel_url: data.cancelUrl ?? data.successUrl,
				client_reference_id: data.providerCustomerId,
				customer: data.providerCustomerId,
				line_items: [{ price: data.providerPriceId, quantity: 1 }],
				metadata: data.metadata,
				mode: 'subscription',
				success_url: data.successUrl,
			});

			if (!session.url) {
				throw new PayKitError('CHECKOUT_FAILED', 'No session URL returned');
			}

			return {
				paymentUrl: session.url,
				providerCheckoutSessionId: session.id,
			};
		},

		async deleteCustomer(data) {
			await client.customers.del(data.providerCustomerId);
		},

		async detachPaymentMethod(data) {
			await client.paymentMethods.detach(data.providerMethodId);
		},

		async getTestClock(data) {
			const clock = await client.testHelpers.testClocks.retrieve(data.testClockId);
			return normalizeStripeTestClock(clock);
		},

		async handleWebhook(data) {
			const signature = data.headers['stripe-signature'];
			if (!signature) {
				throw new PayKitError(
					'WEBHOOK_SIGNATURE_INVALID',
					'Missing stripe-signature header',
				);
			}

			// Use async verification for Workers (uses crypto.subtle)
			const event = await client.webhooks.constructEventAsync(
				data.body,
				signature,
				options.webhookSecret,
			);

			const events: Array<NormalizedWebhookEvent> = [];

			// Subscription events
			if (
				event.type === 'customer.subscription.created' ||
				event.type === 'customer.subscription.updated' ||
				event.type === 'customer.subscription.deleted'
			) {
				const sub = event.data.object as StripeSubscriptionWithExtras;
				const providerCustomerId = getStripeCustomerId(sub.customer);
				if (providerCustomerId) {
					const action =
						event.type === 'customer.subscription.deleted'
							? 'subscription.deleted'
							: 'subscription.updated';
					events.push({
						action: action as NormalizedWebhookEvent['action'],
						providerEventId: event.id,
						raw: {
							providerCustomerId,
							providerSubscriptionId: sub.id,
						},
						subscription:
							action === 'subscription.deleted'
								? undefined
								: normalizeStripeSubscription(sub),
					});
				}
			}

			// Invoice events
			if (
				event.type === 'invoice.paid' ||
				event.type === 'invoice.payment_failed'
			) {
				const inv = event.data.object as StripeInvoiceWithExtras;
				const providerCustomerId = getStripeCustomerId(inv.customer);
				if (providerCustomerId) {
					const action =
						event.type === 'invoice.payment_failed'
							? 'subscription.payment_failed'
							: 'subscription.renewed';
					events.push({
						action: action as NormalizedWebhookEvent['action'],
						invoice: normalizeStripeInvoice(inv),
						providerEventId: event.id,
						raw: {
							providerCustomerId,
							providerSubscriptionId:
								typeof inv.subscription === 'string'
									? inv.subscription
									: (inv.subscription?.id ?? null),
						},
					});
				}
			}

			// Checkout completed — subscription created via checkout
			if (event.type === 'checkout.session.completed') {
				const session = event.data.object;
				const providerCustomerId = getStripeCustomerId(session.customer);
				const providerSubscriptionId =
					typeof session.subscription === 'string'
						? session.subscription
						: (session.subscription?.id ?? null);

				if (
					providerCustomerId &&
					providerSubscriptionId &&
					session.mode === 'subscription'
				) {
					const expandedSub = await retrieveExpandedSubscription(
						client,
						providerSubscriptionId,
					);
					events.push({
						action: 'subscription.created',
						providerEventId: event.id,
						raw: {
							checkoutSessionId: session.id,
							metadata: session.metadata ?? {},
							providerCustomerId,
							providerSubscriptionId,
						},
						subscription: normalizeStripeSubscription(expandedSub),
					});
				}
			}

			return events;
		},

		async listActiveSubscriptions(data) {
			const result = await client.subscriptions.list({
				customer: data.providerCustomerId,
				status: 'active',
			});
			return result.data.map((sub) => ({
				providerSubscriptionId: sub.id,
			}));
		},

		async resumeSubscription(data) {
			let scheduleId = data.providerSubscriptionScheduleId ?? null;
			if (!scheduleId) {
				const sub = await client.subscriptions.retrieve(
					data.providerSubscriptionId,
				);
				scheduleId =
					typeof sub.schedule === 'string'
						? sub.schedule
						: (sub.schedule?.id ?? null);
			}
			if (scheduleId) {
				const schedule = await client.subscriptionSchedules.retrieve(scheduleId);
				if (schedule.status !== 'released' && schedule.status !== 'canceled') {
					await client.subscriptionSchedules.release(scheduleId);
				}
			}

			const updated = (await client.subscriptions.update(
				data.providerSubscriptionId,
				{ cancel_at_period_end: false },
			)) as StripeSubscriptionWithExtras;

			return {
				paymentUrl: null,
				requiredAction: null,
				subscription: normalizeStripeSubscription(updated),
			};
		},

		async scheduleSubscriptionChange(data) {
			if (!data.providerPriceId) {
				throw new PayKitError(
					'INVALID_REQUEST',
					'providerPriceId required for schedule change',
				);
			}

			const currentSub = (await client.subscriptions.retrieve(
				data.providerSubscriptionId,
				{ expand: ['items'] },
			)) as StripeSubscriptionWithExtras;

			const periodEndSeconds = getLatestPeriodEnd(currentSub);
			if (typeof periodEndSeconds !== 'number') {
				throw new PayKitError(
					'PROVIDER_ERROR',
					'Subscription missing period end',
				);
			}

			const currentItems = currentSub.items.data.map(
				(item: { price: { id: string } }) => ({
					price: item.price.id,
					quantity: 1,
				}),
			);

			let schedule: Stripe.SubscriptionSchedule;
			if (data.providerSubscriptionScheduleId) {
				schedule = await client.subscriptionSchedules.retrieve(
					data.providerSubscriptionScheduleId,
				);
			} else {
				const existingScheduleId =
					typeof currentSub.schedule === 'string'
						? currentSub.schedule
						: (currentSub.schedule?.id ?? null);
				schedule = existingScheduleId
					? await client.subscriptionSchedules.retrieve(existingScheduleId)
					: await client.subscriptionSchedules.create({
							from_subscription: data.providerSubscriptionId,
						});
			}

			const currentPhase = schedule.phases[0];
			const currentPhaseStart =
				currentPhase?.start_date ?? Math.floor(Date.now() / 1000);

			await client.subscriptionSchedules.update(schedule.id, {
				end_behavior: 'release',
				phases: [
					{
						end_date: periodEndSeconds,
						items: currentItems,
						start_date: currentPhaseStart,
					},
					{
						items: [{ price: data.providerPriceId, quantity: 1 }],
						start_date: periodEndSeconds,
					},
				],
			});

			const updatedSub = await retrieveExpandedSubscription(
				client,
				data.providerSubscriptionId,
			);

			return {
				paymentUrl: null,
				requiredAction: null,
				subscription: normalizeStripeSubscription(updatedSub),
			};
		},

		async syncProduct(data) {
			let providerProductId = data.existingProviderProductId;
			if (!providerProductId) {
				const stripeProduct = await client.products.create({
					metadata: { paykit_product_id: data.id },
					name: data.name,
				});
				providerProductId = stripeProduct.id;
			} else {
				await client.products.update(providerProductId, {
					name: data.name,
				});
			}

			if (data.existingProviderPriceId) {
				return {
					providerPriceId: data.existingProviderPriceId,
					providerProductId,
				};
			}

			const priceParams: Stripe.PriceCreateParams = {
				currency,
				product: providerProductId,
				unit_amount: data.priceAmount,
			};
			if (data.priceInterval) {
				priceParams.recurring = {
					interval: data.priceInterval as 'month' | 'year',
				};
			}
			const stripePrice = await client.prices.create(priceParams);

			return {
				providerPriceId: stripePrice.id,
				providerProductId,
			};
		},

		async updateSubscription(data) {
			const currentSub = await retrieveExpandedSubscription(
				client,
				data.providerSubscriptionId,
			);
			const currentItem = currentSub.items.data[0];
			if (!currentItem) {
				throw new PayKitError('PROVIDER_ERROR', 'Subscription has no items');
			}

			const updated = (await client.subscriptions.update(
				data.providerSubscriptionId,
				{
					expand: ['latest_invoice.payment_intent'],
					items: [{ id: currentItem.id, price: data.providerPriceId }],
					payment_behavior: 'pending_if_incomplete',
					proration_behavior: 'always_invoice',
				},
			)) as StripeSubscriptionWithExtras;

			const latestInvoice = updated.latest_invoice;
			const inv =
				latestInvoice && typeof latestInvoice !== 'string'
					? normalizeStripeInvoice(latestInvoice)
					: null;
			const paymentIntent =
				latestInvoice && typeof latestInvoice !== 'string'
					? (latestInvoice.payment_intent as
							| Stripe.PaymentIntent
							| null
							| undefined)
					: null;

			return {
				invoice: inv,
				paymentUrl: null,
				requiredAction: normalizeRequiredAction(paymentIntent ?? null),
				subscription: normalizeStripeSubscription(updated),
			};
		},

		async upsertCustomer(data) {
			let testClock: ProviderTestClock | undefined;
			if (data.createTestClock) {
				if (!options.secretKey.startsWith('sk_test_')) {
					throw new PayKitError(
						'PROVIDER_ERROR',
						'Test key required for test clocks',
					);
				}
				const clock = await client.testHelpers.testClocks.create({
					frozen_time: Math.floor(Date.now() / 1000),
					name: data.id,
				});
				testClock = normalizeStripeTestClock(clock);
			}

			const stripeCustomer = await client.customers.create({
				email: data.email,
				metadata: { customerId: data.id, ...data.metadata },
				name: data.name,
				test_clock: testClock?.id,
			});

			return {
				providerCustomer: {
					frozenTime: testClock?.frozenTime.toISOString(),
					id: stripeCustomer.id,
					testClockId: testClock?.id,
				},
			};
		},
	};
}

export function createStripeRuntime(options: StripeProviderConfig): StripeRuntime {
	const client = new Stripe(options.secretKey);
	return createStripeProvider(client, options);
}
