import type { PayKitContext } from '~/core/context';
import { PayKitError } from '~/core/errors';
import type { ProductFeature as StoredProductFeature } from '~/types/models';
import type { NormalizedPlan, NormalizedPlanFeature } from '~/types/schema';

import {
	getLatestProductSnapshot,
	getProviderProduct,
	insertProductVersion,
	replaceProductFeatures,
	updateProductName,
	upsertFeature,
	upsertProviderProduct,
} from './product.service';

export interface SyncProductResult {
	action: 'created' | 'unchanged' | 'updated';
	id: string;
	version: number;
}

function serializeFeatureConfig(config: Record<string, unknown> | null): string {
	return JSON.stringify(config ?? null);
}

function featuresChanged(
	existing: ReadonlyArray<StoredProductFeature>,
	next: ReadonlyArray<NormalizedPlanFeature>,
): boolean {
	if (existing.length !== next.length) return true;

	return existing.some((storedFeature, index) => {
		const nextFeature = next[index];
		if (!nextFeature) return true;

		return (
			storedFeature.featureId !== nextFeature.id ||
			storedFeature.limit !== nextFeature.limit ||
			storedFeature.resetInterval !== nextFeature.resetInterval ||
			serializeFeatureConfig(
				storedFeature.config as Record<string, unknown> | null,
			) !== serializeFeatureConfig(nextFeature.config)
		);
	});
}

function planChanged(
	existing: Awaited<ReturnType<typeof getLatestProductSnapshot>>,
	next: NormalizedPlan,
): boolean {
	if (!existing) return true;

	return (
		existing.product.group !== next.group ||
		existing.product.isDefault !== next.isDefault ||
		(existing.product.priceAmount ?? null) !== next.priceAmount ||
		(existing.product.priceInterval ?? null) !== next.priceInterval ||
		featuresChanged(existing.features, next.includes)
	);
}

export async function dryRunSyncProducts(
	ctx: PayKitContext,
): Promise<Array<SyncProductResult>> {
	const results: Array<SyncProductResult> = [];

	for (const plan of ctx.plans.plans) {
		const existing = await getLatestProductSnapshot(ctx.database, plan.id);
		let action: SyncProductResult['action'] = 'unchanged';

		if (!existing) {
			action = 'created';
		} else if (planChanged(existing, plan)) {
			action = 'created';
		} else if (existing.product.name !== plan.name) {
			action = 'updated';
		}

		results.push({
			action,
			id: plan.id,
			version: existing ? existing.product.version : 1,
		});
	}

	return results;
}

export async function syncProducts(
	ctx: PayKitContext,
): Promise<Array<SyncProductResult>> {
	const results: Array<SyncProductResult> = [];
	const providerId = ctx.provider.id;

	for (const schemaFeature of ctx.plans.features) {
		await upsertFeature(ctx.database, schemaFeature);
	}

	for (const plan of ctx.plans.plans) {
		const existing = await getLatestProductSnapshot(ctx.database, plan.id);
		const existingProviderProduct = existing
			? await getProviderProduct(
					ctx.database,
					existing.product.internalId,
					providerId,
				)
			: null;

		let storedProduct = existing?.product ?? null;
		let action: SyncProductResult['action'] = 'unchanged';

		if (!existing) {
			storedProduct = await insertProductVersion(ctx.database, {
				group: plan.group,
				hash: plan.hash,
				id: plan.id,
				isDefault: plan.isDefault,
				name: plan.name,
				priceAmount: plan.priceAmount,
				priceInterval: plan.priceInterval,
				version: 1,
			});
			await replaceProductFeatures(ctx.database, {
				features: plan.includes,
				productInternalId: storedProduct.internalId,
			});
			action = 'created';
		} else if (planChanged(existing, plan)) {
			storedProduct = await insertProductVersion(ctx.database, {
				group: plan.group,
				hash: plan.hash,
				id: plan.id,
				isDefault: plan.isDefault,
				name: plan.name,
				priceAmount: plan.priceAmount,
				priceInterval: plan.priceInterval,
				version: existing.product.version + 1,
			});
			await replaceProductFeatures(ctx.database, {
				features: plan.includes,
				productInternalId: storedProduct.internalId,
			});
			action = 'created';
		} else if (existing.product.name !== plan.name) {
			await updateProductName(ctx.database, existing.product.internalId, plan.name);
			storedProduct = { ...existing.product, name: plan.name };
			action = 'updated';
		}

		if (!storedProduct) {
			throw new PayKitError('INTERNAL_ERROR', `Failed to sync plan "${plan.id}"`);
		}

		// Sync with provider if the plan has pricing
		if (storedProduct.priceAmount !== null && storedProduct.priceInterval !== null) {
			const shouldReuseExistingPriceId =
				action !== 'created' && existingProviderProduct?.priceId !== undefined;
			const providerResult = await ctx.stripe.syncProduct({
				existingProviderPriceId: shouldReuseExistingPriceId
					? (existingProviderProduct?.priceId ?? null)
					: null,
				existingProviderProductId: existingProviderProduct?.productId ?? null,
				id: plan.id,
				name: plan.name,
				priceAmount: storedProduct.priceAmount,
				priceInterval: storedProduct.priceInterval,
			});

			await upsertProviderProduct(ctx.database, {
				productInternalId: storedProduct.internalId,
				providerId,
				providerPriceId: providerResult.providerPriceId,
				providerProductId: providerResult.providerProductId,
			});
		}

		results.push({
			action,
			id: plan.id,
			version: storedProduct.version,
		});
	}

	return results;
}
