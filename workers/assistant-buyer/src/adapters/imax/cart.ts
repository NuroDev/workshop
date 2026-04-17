import { Result } from 'better-result';
import { CheckoutError, FetchError } from '~/adapters/types';
import { randomUserAgent } from '~/utils/fetch';

export interface CartSession {
	/** Shopify cart token, pulled from the `cart` cookie. */
	cartToken: string;
	/** Origin of the product URL — used to derive follow-on endpoints. */
	origin: string;
}

/**
 * Adds a variant to the Shopify cart on the IMAX storefront via `/cart/add.js`.
 * Captures the `cart` cookie and returns a `CartSession` for subsequent steps.
 */
export async function addToCart(
	productUrl: string,
	variantId: string,
	fetchFn: typeof fetch = fetch,
): Promise<import('better-result').Result<CartSession, CheckoutError | FetchError>> {
	const origin = new URL(productUrl).origin;
	let response: Response;
	try {
		response = await fetchFn(`${origin}/cart/add.js`, {
			body: new URLSearchParams({ id: variantId, quantity: '1' }),
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/x-www-form-urlencoded',
				'User-Agent': randomUserAgent(),
			},
			method: 'POST',
		});
	} catch (err) {
		return Result.err(
			new FetchError({
				message: err instanceof Error ? err.message : 'add-to-cart fetch failed',
			}),
		);
	}

	if (!response.ok) {
		return Result.err(
			new CheckoutError({
				message: `Shopify /cart/add.js returned HTTP ${response.status}`,
				step: 'add_to_cart',
			}),
		);
	}

	const setCookie = response.headers.get('set-cookie') ?? '';
	const cartMatch = setCookie.match(/cart=([^;]+)/);
	if (!cartMatch?.[1]) {
		return Result.err(
			new CheckoutError({
				message: 'Shopify did not return a cart cookie after add-to-cart',
				step: 'add_to_cart',
			}),
		);
	}

	return Result.ok({
		cartToken: cartMatch[1],
		origin,
	});
}
