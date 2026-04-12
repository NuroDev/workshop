import Stripe from 'stripe';

let stripeInstance: Stripe | null = null;

export function getStripe(secretKey: string): Stripe {
	if (!stripeInstance) {
		stripeInstance = new Stripe(secretKey, {
			apiVersion: '2025-04-30.basil',
			httpClient: Stripe.createFetchHttpClient(),
		});
	}
	return stripeInstance;
}

/** Platform pricing plans for PT subscriptions */
export const PLATFORM_PLANS = {
	enterprise: {
		name: 'Enterprise',
		priceId: null,
	},
	pro: {
		name: 'Pro',
		priceId: 'price_pro_monthly',
	},
	starter: {
		name: 'Starter',
		priceId: 'price_starter_monthly',
	},
} as const;
