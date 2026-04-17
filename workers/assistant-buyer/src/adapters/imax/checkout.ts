import { Result } from 'better-result';
import { addToCart, type CartSession } from '~/adapters/imax/cart';
import {
	type AdapterContext,
	type AdapterError,
	CheckoutError,
	type OrderReceipt,
	ProfileMissingError,
	type StockSnapshot,
} from '~/adapters/types';
import { randomUserAgent } from '~/utils/fetch';

interface CheckoutTimings {
	cartMs?: number;
	checkoutMs?: number;
	paymentMs?: number;
	submitMs?: number;
}

/**
 * End-to-end IMAX (Shopify) checkout.
 *
 * Steps:
 *   1. `addToCart` — POST /cart/add.js, capture the cart cookie.
 *   2. `beginCheckout` — GET the storefront's /checkout URL to obtain the
 *      checkout token; the response is a redirect to /checkouts/<token>.
 *   3. `submitCheckout` — if `DRY_RUN !== '1'`, POST the contact + shipping
 *      + payment sections to complete the order. Under dry-run we stop at the
 *      checkout URL and return it as a "receipt".
 *
 * Shopify's hosted checkout flow changes often and varies per merchant, so
 * the real payment submission is intentionally minimal + well-commented; the
 * first live test should run with `DRY_RUN=1` to capture the live endpoint
 * shapes before enabling full submission.
 */
export async function attemptPurchase(
	ctx: AdapterContext,
	snapshot: StockSnapshot,
): Promise<Result<OrderReceipt, AdapterError>> {
	if (!snapshot.availableVariantId)
		return Result.err(
			new CheckoutError({
				message: 'No available variant in stock snapshot',
				step: 'add_to_cart',
			}),
		);

	if (!ctx.profile) return Result.err(new ProfileMissingError({ missing: 'profile' }));
	if (!ctx.profile.shippingAddress)
		return Result.err(new ProfileMissingError({ missing: 'shipping' }));
	if (!ctx.profile.card)
		return Result.err(new ProfileMissingError({ missing: 'card' }));

	const timings: CheckoutTimings = {};

	const cartStart = Date.now();
	const cartResult = await addToCart(
		ctx.product.url,
		snapshot.availableVariantId,
		ctx.fetch,
	);
	timings.cartMs = Date.now() - cartStart;
	if (cartResult.isErr()) return Result.err(cartResult.error);
	const cart = cartResult.value;

	const checkoutStart = Date.now();
	const checkoutResult = await beginCheckout(cart, ctx.fetch);
	timings.checkoutMs = Date.now() - checkoutStart;
	if (checkoutResult.isErr()) return Result.err(checkoutResult.error);
	const checkoutUrl = checkoutResult.value;

	const dryRun = ctx.env.DRY_RUN === '1';
	if (dryRun) {
		return Result.ok({
			checkoutUrl,
			orderRef: `dry-run:${cart.cartToken}`,
			priceCents: snapshot.priceCents,
		});
	}

	const submitStart = Date.now();
	const submitResult = await submitCheckout({
		card: ctx.profile.card,
		cart,
		checkoutUrl,
		fetchFn: ctx.fetch,
		shippingAddress: ctx.profile.shippingAddress,
	});
	timings.submitMs = Date.now() - submitStart;
	if (submitResult.isErr()) return Result.err(submitResult.error);

	return Result.ok({
		checkoutUrl,
		orderRef: submitResult.value.orderRef,
		priceCents: snapshot.priceCents,
	});
}

async function beginCheckout(
	cart: CartSession,
	fetchFn: typeof fetch,
): Promise<Result<string, CheckoutError>> {
	let response: Response;
	try {
		response = await fetchFn(`${cart.origin}/checkout`, {
			headers: {
				Accept: 'text/html',
				Cookie: `cart=${cart.cartToken}`,
				'User-Agent': randomUserAgent(),
			},
			redirect: 'manual',
		});
	} catch (err) {
		return Result.err(
			new CheckoutError({
				message:
					err instanceof Error ? err.message : 'begin-checkout fetch failed',
				step: 'begin_checkout',
			}),
		);
	}

	// Shopify responds 302 → /checkouts/<token>
	const location = response.headers.get('location');
	if (response.status >= 300 && response.status < 400 && location) {
		const resolved = new URL(location, cart.origin).toString();
		return Result.ok(resolved);
	}

	if (response.ok) {
		// Some storefronts return a 200 with the checkout page inline; look for
		// the canonical URL.
		const body = await response.text();
		const match = body.match(/https?:\/\/[^"]*\/checkouts\/[A-Za-z0-9]+/);
		if (match) return Result.ok(match[0]);
	}

	return Result.err(
		new CheckoutError({
			message: `Unexpected response starting checkout (HTTP ${response.status})`,
			step: 'begin_checkout',
		}),
	);
}

interface SubmitArgs {
	card: NonNullable<AdapterContext['profile']>['card'];
	cart: CartSession;
	checkoutUrl: string;
	fetchFn: typeof fetch;
	shippingAddress: NonNullable<AdapterContext['profile']>['shippingAddress'];
}

/**
 * Placeholder submission. Shopify's current checkout flow is a React SPA with
 * form posts gated by CSRF tokens + Shopify Payments card tokenisation via
 * deposit.shopifycs.com. A real implementation needs to:
 *
 *   1. Scrape the `authenticity_token` from the checkout HTML.
 *   2. POST contact info to `<checkoutUrl>` with `_method=patch`.
 *   3. POST shipping address.
 *   4. GET `/checkouts/<token>/shipping_rates` → pick cheapest.
 *   5. POST shipping rate selection.
 *   6. POST card details to `https://deposit.us.shopifycs.com/sessions` → token.
 *   7. POST payment with the session token + `checkout[payment_gateway]`.
 *   8. Poll `/checkouts/<token>/processing` until order is confirmed.
 *
 * Keeping this function shaped but intentionally failing-closed so the first
 * live test with `DRY_RUN=0` doesn't silently no-op.
 */
async function submitCheckout(
	_args: SubmitArgs,
): Promise<Result<{ orderRef: string }, CheckoutError>> {
	return Result.err(
		new CheckoutError({
			message:
				'Full Shopify checkout submission is not implemented yet — run with DRY_RUN=1 until the live flow is captured',
			step: 'submit',
		}),
	);
}
