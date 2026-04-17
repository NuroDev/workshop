import { Result } from 'better-result';
import {
	type AdapterContext,
	type AdapterError,
	BlockedError,
	FetchError,
	ParseError,
	type StockSnapshot,
} from '~/adapters/types';
import { randomUserAgent } from '~/utils/fetch';

interface ShopifyVariant {
	available?: boolean;
	id: number;
	inventory_quantity?: number;
	price?: string;
	title?: string;
}

interface ShopifyProduct {
	product: {
		id: number;
		title?: string;
		variants: Array<ShopifyVariant>;
	};
}

/**
 * Derives the Shopify JSON endpoint for a product URL. IMAX store follows the
 * standard Shopify path so `/products/:slug` → `/products/:slug.json`.
 */
export function productJsonUrl(url: string): string {
	const parsed = new URL(url);
	parsed.search = '';
	if (!parsed.pathname.endsWith('.json')) parsed.pathname = `${parsed.pathname}.json`;
	return parsed.toString();
}

export async function checkStock(
	ctx: AdapterContext,
): Promise<Result<StockSnapshot, AdapterError>> {
	const url = productJsonUrl(ctx.product.url);
	let response: Response;
	try {
		response = await ctx.fetch(url, {
			headers: {
				Accept: 'application/json',
				'User-Agent': randomUserAgent(),
			},
		});
	} catch (err) {
		return Result.err(
			new FetchError({
				message: err instanceof Error ? err.message : 'fetch failed',
			}),
		);
	}

	if (response.status === 403 || response.status === 429)
		return Result.err(
			new BlockedError({
				hint: `IMAX returned HTTP ${response.status}`,
				message: 'Blocked or rate-limited by origin',
			}),
		);

	if (!response.ok)
		return Result.err(
			new FetchError({
				message: `IMAX returned HTTP ${response.status}`,
				status: response.status,
			}),
		);

	let payload: ShopifyProduct;
	try {
		payload = (await response.json()) as ShopifyProduct;
	} catch {
		return Result.err(new ParseError({ message: 'Malformed Shopify product JSON' }));
	}

	if (!payload?.product?.variants || !Array.isArray(payload.product.variants))
		return Result.err(
			new ParseError({ message: 'No variants in Shopify product payload' }),
		);

	const available = payload.product.variants.find((v) => {
		if (v.available === true) return true;
		if (typeof v.inventory_quantity === 'number' && v.inventory_quantity > 0)
			return true;
		return false;
	});

	const priceCents = (() => {
		const raw = (available ?? payload.product.variants[0])?.price;
		if (!raw) return undefined;
		const asFloat = Number.parseFloat(raw);
		return Number.isFinite(asFloat) ? Math.round(asFloat * 100) : undefined;
	})();

	const snapshot: StockSnapshot = {
		availableVariantId: available ? String(available.id) : undefined,
		inStock: available !== undefined,
		observedAt: Date.now(),
		priceCents,
		title: payload.product.title,
	};

	return Result.ok(snapshot);
}
