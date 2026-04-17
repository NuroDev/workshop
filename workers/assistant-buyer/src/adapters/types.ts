import { Result, TaggedError } from 'better-result';
import type { Product } from '~/db/schema';

export interface DecryptedProfile {
	card: {
		cvv: string;
		expiryMonth: number;
		expiryYear: number;
		name: string;
		number: string;
	} | null;
	credentials: Record<string, { email: string; password: string }> | null;
	id: string;
	label: string;
	shippingAddress: {
		city: string;
		country: string;
		email?: string;
		line1: string;
		line2?: string;
		name: string;
		phone?: string;
		postalCode: string;
		state?: string;
	} | null;
}

export interface StockSnapshot {
	availableVariantId?: string;
	currency?: string;
	inStock: boolean;
	observedAt: number;
	priceCents?: number;
	title?: string;
}

export interface OrderReceipt {
	checkoutUrl?: string;
	orderRef: string;
	priceCents?: number;
}

/* Tagged errors — each adapter outcome gets a discriminant so watchers can
 * exhaustive-switch them. */

export class FetchError extends TaggedError('FetchError')<{
	message: string;
	status?: number;
}>() {}

export class ParseError extends TaggedError('ParseError')<{
	message: string;
}>() {}

export class BlockedError extends TaggedError('BlockedError')<{
	hint?: string;
	message: string;
}>() {}

export class QueuedError extends TaggedError('QueuedError')<{
	message: string;
	positionHint?: string;
}>() {}

export class CheckoutError extends TaggedError('CheckoutError')<{
	message: string;
	step: 'add_to_cart' | 'begin_checkout' | 'payment' | 'submit';
}>() {}

export class ProfileMissingError extends TaggedError('ProfileMissingError')<{
	missing: 'card' | 'credentials' | 'profile' | 'shipping';
}>() {}

export type AdapterError =
	| BlockedError
	| CheckoutError
	| FetchError
	| ParseError
	| ProfileMissingError
	| QueuedError;

export interface AdapterContext {
	env: Cloudflare.Env;
	fetch: typeof fetch;
	product: Product;
	profile: DecryptedProfile | null;
}

export interface StoreAdapter {
	attemptPurchase?(
		ctx: AdapterContext,
		snapshot: StockSnapshot,
	): Promise<Result<OrderReceipt, AdapterError>>;
	checkStock(ctx: AdapterContext): Promise<Result<StockSnapshot, AdapterError>>;
	slug: 'imax' | 'ticketmaster';
}
