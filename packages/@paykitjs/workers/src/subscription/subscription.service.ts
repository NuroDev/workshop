import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { PayKitContext } from '~/core/context';
import { PayKitError } from '~/core/errors';
import { generateId } from '~/core/utils';
import {
	findCustomerByProviderCustomerId,
	getCustomerById,
	setProviderCustomer,
	upsertProviderCustomer,
} from '~/customer/customer.service';
import type { PayKitDatabase } from '~/database/index';
import { entitlement, metadata, subscription } from '~/database/schema';
import { getDefaultPaymentMethod } from '~/payment-method/payment-method.service';
import {
	getLatestProduct,
	getProductByProviderPriceId,
	getProductFeatures,
	getProviderProduct,
} from '~/product/product.service';
import type { ProviderSubscription } from '~/providers/provider';
import type { Subscription } from '~/types/models';
import type { NormalizedPlan } from '~/types/schema';

import type {
	SubscribeContext,
	SubscribeInput,
	SubscribeResult,
} from './subscription.types';

// --- Core subscribe flow ---

export async function subscribeToPlan(
	ctx: PayKitContext,
	input: SubscribeInput,
): Promise<SubscribeResult> {
	const plan = ctx.plans.planMap.get(input.planId);
	if (!plan) {
		throw new PayKitError('PLAN_NOT_FOUND', `Plan "${input.planId}" not found`);
	}

	const customerRow = await getCustomerById(ctx.database, input.customerId);
	if (!customerRow) {
		throw new PayKitError('CUSTOMER_NOT_FOUND');
	}

	const subscribeCtx = await loadSubscribeContext(ctx, input.customerId, plan);

	if (subscribeCtx.isSamePlan) {
		return handleSamePlan(ctx, subscribeCtx, input);
	}

	if (!subscribeCtx.currentSubscription) {
		return handleInitialSubscription(ctx, subscribeCtx, input, plan);
	}

	if (subscribeCtx.isLocal) {
		return handleLocalPlanSwitch(ctx, subscribeCtx, input, plan);
	}

	if (subscribeCtx.isDowngrade) {
		if (plan.priceAmount === null) {
			return handleCancelToFree(ctx, subscribeCtx, input, plan);
		}
		return handleScheduledDowngrade(ctx, subscribeCtx, input, plan);
	}

	return handleUpgrade(ctx, subscribeCtx, input, plan);
}

// --- Context loading ---

async function loadSubscribeContext(
	ctx: PayKitContext,
	customerId: string,
	plan: NormalizedPlan,
): Promise<SubscribeContext> {
	const targetProduct = await getLatestProduct(ctx.database, plan.id);
	if (!targetProduct) {
		throw new PayKitError(
			'PRODUCT_NOT_FOUND',
			`Product for plan "${plan.id}" not found. Run product sync first.`,
		);
	}

	// Get current active subscription in same group
	const currentSubscription = await getActiveSubscriptionInGroup(
		ctx.database,
		customerId,
		plan.group,
	);

	const isSamePlan =
		currentSubscription?.productInternalId === targetProduct.internalId;
	const isLocal = currentSubscription ? !currentSubscription.providerId : false;

	// Determine upgrade vs downgrade by comparing price amounts
	let isUpgrade = false;
	let isDowngrade = false;
	if (currentSubscription && !isSamePlan) {
		const currentProduct = await ctx.database.query.product.findFirst({
			where: (p, { eq: e }) =>
				e(p.internalId, currentSubscription.productInternalId),
		});
		const currentPrice = currentProduct?.priceAmount ?? 0;
		const targetPrice = plan.priceAmount ?? 0;
		isUpgrade = targetPrice > currentPrice;
		isDowngrade = targetPrice < currentPrice;
	}

	// Get provider price ID for the target product
	const providerProduct = await getProviderProduct(
		ctx.database,
		targetProduct.internalId,
		ctx.provider.id,
	);

	return {
		currentSubscription,
		isDowngrade,
		isLocal,
		isSamePlan,
		isUpgrade,
		providerPriceId: providerProduct?.priceId ?? null,
		targetProductInternalId: targetProduct.internalId,
	};
}

async function getActiveSubscriptionInGroup(
	database: PayKitDatabase,
	customerId: string,
	group: string,
): Promise<Subscription | null> {
	// Find any active/trialing subscription whose product is in the same group
	const rows = await database
		.select()
		.from(subscription)
		.where(
			and(
				eq(subscription.customerId, customerId),
				inArray(subscription.status, ['active', 'trialing', 'scheduled']),
				isNull(subscription.endedAt),
			),
		);

	for (const row of rows) {
		const product = await database.query.product.findFirst({
			where: (p, { eq: e }) => e(p.internalId, row.productInternalId),
		});
		if (product?.group === group) return row;
	}

	return null;
}

// --- Scenario handlers ---

async function handleSamePlan(
	ctx: PayKitContext,
	subscribeCtx: SubscribeContext,
	_input: SubscribeInput,
): Promise<SubscribeResult> {
	const sub = subscribeCtx.currentSubscription;
	if (!sub) return { paymentUrl: null, subscriptionId: null };

	// If subscription is pending cancellation, resume it
	if (sub.cancelAtPeriodEnd && sub.providerId) {
		const result = await ctx.stripe.resumeSubscription({
			providerSubscriptionId: sub.providerId,
			providerSubscriptionScheduleId: (
				sub.providerData as Record<string, unknown> | null
			)?.scheduleId as string | undefined,
		});

		await updateSubscriptionFromProvider(ctx.database, sub.id, result);
	}

	// Clear any scheduled product switch
	if (sub.scheduledProductId) {
		await ctx.database
			.update(subscription)
			.set({ scheduledProductId: null, updatedAt: new Date() })
			.where(eq(subscription.id, sub.id));
	}

	return { paymentUrl: null, subscriptionId: sub.id };
}

async function handleInitialSubscription(
	ctx: PayKitContext,
	subscribeCtx: SubscribeContext,
	input: SubscribeInput,
	plan: NormalizedPlan,
): Promise<SubscribeResult> {
	// Free plan — create local subscription
	if (plan.priceAmount === null || !subscribeCtx.providerPriceId) {
		return createLocalSubscription(
			ctx,
			input.customerId,
			subscribeCtx.targetProductInternalId,
		);
	}

	const providerCustomer = await upsertProviderCustomer(ctx, input.customerId);
	const providerCustomerId = providerCustomer.id;

	// Check if customer has a payment method; if so, create directly
	const hasPaymentMethod = await getDefaultPaymentMethod(ctx.database, {
		customerId: input.customerId,
		providerId: ctx.provider.id,
	});

	if (hasPaymentMethod && !input.forceCheckout) {
		const result = await ctx.stripe.createSubscription({
			providerCustomerId,
			providerPriceId: subscribeCtx.providerPriceId,
		});

		return createSubscriptionFromProvider(
			ctx,
			input.customerId,
			subscribeCtx.targetProductInternalId,
			result,
		);
	}

	// Otherwise use checkout
	return createCheckoutSubscription(ctx, input, subscribeCtx, providerCustomerId);
}

async function handleLocalPlanSwitch(
	ctx: PayKitContext,
	subscribeCtx: SubscribeContext,
	input: SubscribeInput,
	plan: NormalizedPlan,
): Promise<SubscribeResult> {
	const currentSub = subscribeCtx.currentSubscription!;

	// End the old subscription
	await endSubscription(ctx.database, currentSub.id);

	// Free plan — create new local subscription
	if (plan.priceAmount === null || !subscribeCtx.providerPriceId) {
		return createLocalSubscription(
			ctx,
			input.customerId,
			subscribeCtx.targetProductInternalId,
		);
	}

	// Paid plan — need checkout
	const providerCustomer = await upsertProviderCustomer(ctx, input.customerId);
	return createCheckoutSubscription(ctx, input, subscribeCtx, providerCustomer.id);
}

async function handleCancelToFree(
	ctx: PayKitContext,
	subscribeCtx: SubscribeContext,
	_input: SubscribeInput,
	_plan: NormalizedPlan,
): Promise<SubscribeResult> {
	const currentSub = subscribeCtx.currentSubscription!;

	// Cancel the paid subscription at period end
	if (currentSub.providerId) {
		await ctx.stripe.cancelSubscription({
			currentPeriodEndAt: currentSub.currentPeriodEndAt,
			providerSubscriptionId: currentSub.providerId,
			providerSubscriptionScheduleId: (
				currentSub.providerData as Record<string, unknown> | null
			)?.scheduleId as string | undefined,
		});
	}

	await ctx.database
		.update(subscription)
		.set({
			cancelAtPeriodEnd: true,
			canceled: true,
			canceledAt: new Date(),
			scheduledProductId: subscribeCtx.targetProductInternalId,
			updatedAt: new Date(),
		})
		.where(eq(subscription.id, currentSub.id));

	return { paymentUrl: null, subscriptionId: currentSub.id };
}

async function handleScheduledDowngrade(
	ctx: PayKitContext,
	subscribeCtx: SubscribeContext,
	_input: SubscribeInput,
	_plan: NormalizedPlan,
): Promise<SubscribeResult> {
	const currentSub = subscribeCtx.currentSubscription!;

	if (currentSub.providerId && subscribeCtx.providerPriceId) {
		await ctx.stripe.scheduleSubscriptionChange({
			providerPriceId: subscribeCtx.providerPriceId,
			providerSubscriptionId: currentSub.providerId,
			providerSubscriptionScheduleId: (
				currentSub.providerData as Record<string, unknown> | null
			)?.scheduleId as string | undefined,
		});
	}

	await ctx.database
		.update(subscription)
		.set({
			scheduledProductId: subscribeCtx.targetProductInternalId,
			updatedAt: new Date(),
		})
		.where(eq(subscription.id, currentSub.id));

	return { paymentUrl: null, subscriptionId: currentSub.id };
}

async function handleUpgrade(
	ctx: PayKitContext,
	subscribeCtx: SubscribeContext,
	input: SubscribeInput,
	_plan: NormalizedPlan,
): Promise<SubscribeResult> {
	const currentSub = subscribeCtx.currentSubscription!;

	if (!subscribeCtx.providerPriceId) {
		throw new PayKitError(
			'PRODUCT_NOT_FOUND',
			'Target plan has no provider price. Run product sync.',
		);
	}

	// If the current subscription has a provider subscription, update it directly
	if (currentSub.providerId && !input.forceCheckout) {
		const result = await ctx.stripe.updateSubscription({
			providerPriceId: subscribeCtx.providerPriceId,
			providerSubscriptionId: currentSub.providerId,
		});

		// Update subscription product
		const now = new Date();
		await ctx.database
			.update(subscription)
			.set({
				cancelAtPeriodEnd: false,
				canceled: false,
				canceledAt: null,
				currentPeriodEndAt:
					result.subscription?.currentPeriodEndAt ??
					currentSub.currentPeriodEndAt,
				currentPeriodStartAt:
					result.subscription?.currentPeriodStartAt ??
					currentSub.currentPeriodStartAt,
				productInternalId: subscribeCtx.targetProductInternalId,
				providerId:
					result.subscription?.providerSubscriptionId ?? currentSub.providerId,
				scheduledProductId: null,
				status: result.subscription?.status ?? 'active',
				updatedAt: now,
			})
			.where(eq(subscription.id, currentSub.id));

		// Recreate entitlements for the new product
		await recreateEntitlements(
			ctx,
			currentSub.id,
			input.customerId,
			subscribeCtx.targetProductInternalId,
		);

		return {
			paymentUrl: result.paymentUrl,
			subscriptionId: currentSub.id,
		};
	}

	// Otherwise, need checkout
	const providerCustomer = await upsertProviderCustomer(ctx, input.customerId);
	return createCheckoutSubscription(ctx, input, subscribeCtx, providerCustomer.id);
}

// --- Subscription record helpers ---

async function createLocalSubscription(
	ctx: PayKitContext,
	customerId: string,
	productInternalId: string,
): Promise<SubscribeResult> {
	const now = new Date();
	const id = generateId();

	await ctx.database.insert(subscription).values({
		createdAt: now,
		customerId,
		id,
		productInternalId,
		startedAt: now,
		status: 'active',
		updatedAt: now,
	});

	await createEntitlements(ctx, id, customerId, productInternalId);

	return { paymentUrl: null, subscriptionId: id };
}

async function createCheckoutSubscription(
	ctx: PayKitContext,
	input: SubscribeInput,
	subscribeCtx: SubscribeContext,
	providerCustomerId: string,
): Promise<SubscribeResult> {
	if (!subscribeCtx.providerPriceId) {
		throw new PayKitError('PRODUCT_NOT_FOUND', 'No provider price for checkout');
	}

	if (!input.successUrl) {
		throw new PayKitError('INVALID_REQUEST', 'successUrl is required for checkout');
	}

	const metadataId = generateId();
	await ctx.database.insert(metadata).values({
		createdAt: new Date(),
		data: {
			customerId: input.customerId,
			previousSubscriptionId: subscribeCtx.currentSubscription?.id ?? null,
			targetProductInternalId: subscribeCtx.targetProductInternalId,
		},
		id: metadataId,
		providerId: ctx.provider.id,
		type: 'checkout',
	});

	const result = await ctx.stripe.createSubscriptionCheckout({
		cancelUrl: input.cancelUrl,
		metadata: { paykit_metadata_id: metadataId },
		providerCustomerId,
		providerPriceId: subscribeCtx.providerPriceId,
		successUrl: input.successUrl,
	});

	// Store checkout session ID for later lookup
	await ctx.database
		.update(metadata)
		.set({ providerCheckoutSessionId: result.providerCheckoutSessionId })
		.where(eq(metadata.id, metadataId));

	return {
		paymentUrl: result.paymentUrl,
		subscriptionId: null,
	};
}

async function createSubscriptionFromProvider(
	ctx: PayKitContext,
	customerId: string,
	productInternalId: string,
	result: ProviderSubscriptionResult,
): Promise<SubscribeResult> {
	if (!result.subscription) {
		return { paymentUrl: result.paymentUrl, subscriptionId: null };
	}

	const now = new Date();
	const id = generateId();

	await ctx.database.insert(subscription).values({
		createdAt: now,
		currentPeriodEndAt: result.subscription.currentPeriodEndAt,
		currentPeriodStartAt: result.subscription.currentPeriodStartAt,
		customerId,
		id,
		productInternalId,
		providerData: {
			scheduleId: result.subscription.providerSubscriptionScheduleId ?? null,
		},
		providerId: result.subscription.providerSubscriptionId,
		startedAt: now,
		status: result.subscription.status,
		updatedAt: now,
	});

	await createEntitlements(ctx, id, customerId, productInternalId);

	return {
		paymentUrl: result.paymentUrl,
		subscriptionId: id,
	};
}

async function updateSubscriptionFromProvider(
	database: PayKitDatabase,
	subscriptionId: string,
	result: ProviderSubscriptionResult,
): Promise<void> {
	if (!result.subscription) return;

	await database
		.update(subscription)
		.set({
			cancelAtPeriodEnd: result.subscription.cancelAtPeriodEnd,
			canceled: result.subscription.cancelAtPeriodEnd,
			canceledAt: result.subscription.canceledAt,
			currentPeriodEndAt: result.subscription.currentPeriodEndAt,
			currentPeriodStartAt: result.subscription.currentPeriodStartAt,
			endedAt: result.subscription.endedAt,
			providerId: result.subscription.providerSubscriptionId,
			status: result.subscription.status,
			updatedAt: new Date(),
		})
		.where(eq(subscription.id, subscriptionId));
}

async function endSubscription(
	database: PayKitDatabase,
	subscriptionId: string,
): Promise<void> {
	const now = new Date();
	await database
		.update(subscription)
		.set({
			endedAt: now,
			status: 'ended',
			updatedAt: now,
		})
		.where(eq(subscription.id, subscriptionId));

	// Delete entitlements for the ended subscription
	await database
		.delete(entitlement)
		.where(eq(entitlement.subscriptionId, subscriptionId));
}

// --- Entitlement provisioning ---

async function createEntitlements(
	ctx: PayKitContext,
	subscriptionId: string,
	customerId: string,
	productInternalId: string,
): Promise<void> {
	const features = await getProductFeatures(ctx.database, productInternalId);
	const now = new Date();

	for (const feat of features) {
		const nextResetAt =
			feat.resetInterval && feat.limit !== null
				? addResetInterval(now, feat.resetInterval)
				: null;

		await ctx.database.insert(entitlement).values({
			balance: feat.limit,
			createdAt: now,
			customerId,
			featureId: feat.featureId,
			id: generateId(),
			limit: feat.limit,
			nextResetAt,
			subscriptionId,
			updatedAt: now,
		});
	}
}

async function recreateEntitlements(
	ctx: PayKitContext,
	subscriptionId: string,
	customerId: string,
	productInternalId: string,
): Promise<void> {
	await ctx.database
		.delete(entitlement)
		.where(eq(entitlement.subscriptionId, subscriptionId));
	await createEntitlements(ctx, subscriptionId, customerId, productInternalId);
}

function addResetInterval(date: Date, resetInterval: string): Date {
	const next = new Date(date);
	if (resetInterval === 'day') next.setUTCDate(next.getUTCDate() + 1);
	if (resetInterval === 'week') next.setUTCDate(next.getUTCDate() + 7);
	if (resetInterval === 'month') {
		const day = next.getUTCDate();
		next.setUTCMonth(next.getUTCMonth() + 1);
		if (next.getUTCDate() !== day) next.setUTCDate(0);
	}
	if (resetInterval === 'year') {
		const day = next.getUTCDate();
		next.setUTCFullYear(next.getUTCFullYear() + 1);
		if (next.getUTCDate() !== day) next.setUTCDate(0);
	}
	return next;
}

// --- Webhook integration ---

export async function applySubscriptionWebhookAction(
	ctx: PayKitContext,
	action: {
		data: {
			providerCustomerId: string;
			subscription: ProviderSubscription;
		};
		type: string;
	},
): Promise<string | null> {
	const customerRow = await findCustomerByProviderCustomerId(ctx.database, {
		providerCustomerId: action.data.providerCustomerId,
		providerId: ctx.provider.id,
	});
	if (!customerRow) return null;

	const providerSub = action.data.subscription;

	// Find existing subscription by provider ID
	const existingSub = await ctx.database.query.subscription.findFirst({
		where: eq(subscription.providerId, providerSub.providerSubscriptionId),
	});

	if (action.type === 'subscription.deleted') {
		if (existingSub) {
			await endSubscription(ctx.database, existingSub.id);
		}
		return customerRow.id;
	}

	if (existingSub) {
		// Update existing
		const now = new Date();
		const updates: Partial<Subscription> = {
			cancelAtPeriodEnd: providerSub.cancelAtPeriodEnd,
			canceled: providerSub.cancelAtPeriodEnd,
			canceledAt: providerSub.canceledAt,
			currentPeriodEndAt: providerSub.currentPeriodEndAt,
			currentPeriodStartAt: providerSub.currentPeriodStartAt,
			endedAt: providerSub.endedAt,
			status: providerSub.status as string,
			updatedAt: now,
		};

		// If plan changed (different price ID), update product reference
		if (providerSub.providerPriceId) {
			const newProduct = await getProductByProviderPriceId(ctx.database, {
				providerId: ctx.provider.id,
				providerPriceId: providerSub.providerPriceId,
			});
			if (newProduct && newProduct.internalId !== existingSub.productInternalId) {
				updates.productInternalId = newProduct.internalId;
				await recreateEntitlements(
					ctx,
					existingSub.id,
					customerRow.id,
					newProduct.internalId,
				);
			}
		}

		// Handle scheduled product switch completing
		if (
			existingSub.scheduledProductId &&
			providerSub.status === 'active' &&
			!providerSub.cancelAtPeriodEnd
		) {
			const scheduledProduct = await ctx.database.query.product.findFirst({
				where: (p, { eq: e }) => e(p.internalId, existingSub.scheduledProductId!),
			});
			if (scheduledProduct) {
				updates.productInternalId = scheduledProduct.internalId;
				updates.scheduledProductId = null;
				await recreateEntitlements(
					ctx,
					existingSub.id,
					customerRow.id,
					scheduledProduct.internalId,
				);
			}
		}

		await ctx.database
			.update(subscription)
			.set(updates)
			.where(eq(subscription.id, existingSub.id));
	} else {
		// Create new subscription from webhook
		const productInternalId = providerSub.providerPriceId
			? (
					await getProductByProviderPriceId(ctx.database, {
						providerId: ctx.provider.id,
						providerPriceId: providerSub.providerPriceId,
					})
				)?.internalId
			: null;

		if (!productInternalId) return customerRow.id;

		const id = generateId();
		const now = new Date();

		await ctx.database.insert(subscription).values({
			cancelAtPeriodEnd: providerSub.cancelAtPeriodEnd,
			createdAt: now,
			currentPeriodEndAt: providerSub.currentPeriodEndAt,
			currentPeriodStartAt: providerSub.currentPeriodStartAt,
			customerId: customerRow.id,
			id,
			productInternalId,
			providerData: {
				scheduleId: providerSub.providerSubscriptionScheduleId ?? null,
			},
			providerId: providerSub.providerSubscriptionId,
			startedAt: now,
			status: providerSub.status,
			updatedAt: now,
		});

		await createEntitlements(ctx, id, customerRow.id, productInternalId);
	}

	return customerRow.id;
}

/**
 * Handle checkout completion — looks up metadata, creates subscription record.
 */
export async function prepareSubscribeCheckoutCompleted(
	ctx: PayKitContext,
	input: {
		providerCheckoutSessionId: string;
		providerCustomerId: string;
		subscription: ProviderSubscription;
	},
): Promise<string | null> {
	// Find metadata for this checkout session
	const metadataRow = await ctx.database.query.metadata.findFirst({
		where: and(
			eq(metadata.providerId, ctx.provider.id),
			eq(metadata.providerCheckoutSessionId, input.providerCheckoutSessionId),
		),
	});
	if (!metadataRow) return null;

	const data = metadataRow.data as {
		customerId: string;
		previousSubscriptionId: string | null;
		targetProductInternalId: string;
	};

	// End previous subscription if it exists
	if (data.previousSubscriptionId) {
		await endSubscription(ctx.database, data.previousSubscriptionId);
	}

	// Update provider customer mapping
	await setProviderCustomer(ctx.database, data.customerId, ctx.provider.id, {
		id: input.providerCustomerId,
	});

	// Create subscription from provider result
	const id = generateId();
	const now = new Date();

	await ctx.database.insert(subscription).values({
		cancelAtPeriodEnd: input.subscription.cancelAtPeriodEnd,
		createdAt: now,
		currentPeriodEndAt: input.subscription.currentPeriodEndAt,
		currentPeriodStartAt: input.subscription.currentPeriodStartAt,
		customerId: data.customerId,
		id,
		productInternalId: data.targetProductInternalId,
		providerData: {
			scheduleId: input.subscription.providerSubscriptionScheduleId ?? null,
		},
		providerId: input.subscription.providerSubscriptionId,
		startedAt: now,
		status: input.subscription.status,
		updatedAt: now,
	});

	await createEntitlements(ctx, id, data.customerId, data.targetProductInternalId);

	// Clean up metadata
	await ctx.database.delete(metadata).where(eq(metadata.id, metadataRow.id));

	return data.customerId;
}
