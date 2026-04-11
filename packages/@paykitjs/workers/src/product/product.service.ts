import { and, desc, eq, sql } from 'drizzle-orm';
import { PayKitError } from '~/core/errors';
import { generateId } from '~/core/utils';
import type { PayKitDatabase } from '~/database/index';
import { feature, product, productFeature } from '~/database/schema';
import type {
	Feature,
	Product,
	ProductFeature as StoredProductFeature,
} from '~/types/models';
import type { NormalizedFeature, NormalizedPlanFeature } from '~/types/schema';

export interface StoredProductSnapshot {
	features: ReadonlyArray<StoredProductFeature>;
	product: Product;
}

export interface StoredProductWithProvider extends Product {
	providerPriceId: string | null;
	providerProductId: string | null;
}

export function withProviderInfo(
	storedProduct: Product,
	providerId: string,
): StoredProductWithProvider {
	const providerMap = (storedProduct.provider ?? {}) as Record<
		string,
		{ priceId: string | null; productId: string }
	>;
	const providerInfo = providerMap[providerId];
	return {
		...storedProduct,
		providerPriceId: providerInfo?.priceId ?? null,
		providerProductId: providerInfo?.productId ?? null,
	};
}

export async function getFeatureById(
	database: PayKitDatabase,
	featureId: string,
): Promise<Feature | null> {
	const result = await database.query.feature.findFirst({
		where: eq(feature.id, featureId),
	});
	return result ?? null;
}

export async function upsertFeature(
	database: PayKitDatabase,
	input: NormalizedFeature,
): Promise<Feature> {
	const now = new Date();
	const rows = await database
		.insert(feature)
		.values({
			createdAt: now,
			id: input.id,
			type: input.type,
			updatedAt: now,
		})
		.onConflictDoUpdate({
			set: {
				type: input.type,
				updatedAt: now,
			},
			target: feature.id,
		})
		.returning();

	const row = rows[0];
	if (!row) {
		throw new PayKitError('INTERNAL_ERROR', `Failed to upsert feature "${input.id}"`);
	}

	return row;
}

export async function getLatestProduct(
	database: PayKitDatabase,
	id: string,
): Promise<Product | null> {
	const result = await database.query.product.findFirst({
		orderBy: (p, { desc: d }) => [d(p.version)],
		where: eq(product.id, id),
	});
	return result ?? null;
}

export async function getLatestProductSnapshot(
	database: PayKitDatabase,
	id: string,
): Promise<StoredProductSnapshot | null> {
	const storedProduct = await getLatestProduct(database, id);
	if (!storedProduct) return null;

	const storedFeatures = await getProductFeatures(database, storedProduct.internalId);
	return {
		features: storedFeatures,
		product: storedProduct,
	};
}

export async function insertProductVersion(
	database: PayKitDatabase,
	input: {
		group: string;
		hash: string;
		id: string;
		isDefault: boolean;
		name: string;
		priceAmount: number | null;
		priceInterval: string | null;
		version: number;
	},
): Promise<Product> {
	const now = new Date();
	const internalId = generateId();

	await database.insert(product).values({
		createdAt: now,
		group: input.group,
		hash: input.hash,
		id: input.id,
		internalId,
		isDefault: input.isDefault,
		name: input.name,
		priceAmount: input.priceAmount,
		priceInterval: input.priceInterval,
		updatedAt: now,
		version: input.version,
	});

	return {
		createdAt: now,
		group: input.group,
		hash: input.hash,
		id: input.id,
		internalId,
		isDefault: input.isDefault,
		name: input.name,
		priceAmount: input.priceAmount,
		priceInterval: input.priceInterval,
		provider: {},
		updatedAt: now,
		version: input.version,
	};
}

export async function updateProductName(
	database: PayKitDatabase,
	internalId: string,
	name: string,
): Promise<void> {
	await database
		.update(product)
		.set({ name, updatedAt: new Date() })
		.where(eq(product.internalId, internalId));
}

export async function getProductFeatures(
	database: PayKitDatabase,
	productInternalId: string,
): Promise<ReadonlyArray<StoredProductFeature>> {
	return database.query.productFeature.findMany({
		orderBy: (pf) => [pf.featureId],
		where: eq(productFeature.productInternalId, productInternalId),
	});
}

export async function replaceProductFeatures(
	database: PayKitDatabase,
	input: {
		features: ReadonlyArray<NormalizedPlanFeature>;
		productInternalId: string;
	},
): Promise<void> {
	await database
		.delete(productFeature)
		.where(eq(productFeature.productInternalId, input.productInternalId));

	if (input.features.length === 0) return;

	const now = new Date();
	for (const planFeature of input.features) {
		await database.insert(productFeature).values({
			config: planFeature.config,
			createdAt: now,
			featureId: planFeature.id,
			limit: planFeature.limit,
			productInternalId: input.productInternalId,
			resetInterval: planFeature.resetInterval,
			updatedAt: now,
		});
	}
}

export async function getProviderProduct(
	database: PayKitDatabase,
	productInternalId: string,
	providerId: string,
): Promise<{ priceId: string | null; productId: string } | null> {
	const row = await database.query.product.findFirst({
		where: eq(product.internalId, productInternalId),
	});
	if (!row) return null;

	const providerMap = row.provider as Record<
		string,
		{ priceId: string | null; productId: string }
	>;
	return providerMap[providerId] ?? null;
}

export async function upsertProviderProduct(
	database: PayKitDatabase,
	input: {
		productInternalId: string;
		providerId: string;
		providerPriceId?: string | null;
		providerProductId: string;
	},
): Promise<void> {
	const existing = await database.query.product.findFirst({
		where: eq(product.internalId, input.productInternalId),
	});
	if (!existing) return;

	const providerMap = (existing.provider ?? {}) as Record<
		string,
		{ priceId: string | null; productId: string }
	>;
	providerMap[input.providerId] = {
		priceId: input.providerPriceId ?? null,
		productId: input.providerProductId,
	};

	await database
		.update(product)
		.set({ provider: providerMap, updatedAt: new Date() })
		.where(eq(product.internalId, input.productInternalId));
}

export async function getDefaultProductInGroup(
	database: PayKitDatabase,
	group: string,
): Promise<Product | null> {
	const row = await database.query.product.findFirst({
		orderBy: [desc(product.version)],
		where: and(eq(product.group, group), eq(product.isDefault, true)),
	});
	return row ?? null;
}

export async function getProductByProviderPriceId(
	database: PayKitDatabase,
	input: { providerId: string; providerPriceId: string },
): Promise<Product | null> {
	// SQLite JSON path query for the provider price ID
	const row = await database.query.product.findFirst({
		where: sql`json_extract(${product.provider}, '$.' || ${input.providerId} || '.priceId') = ${input.providerPriceId}`,
	});
	return row ?? null;
}
