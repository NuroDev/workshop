import { env } from 'cloudflare:workers';
import { vi } from 'vitest';
import type { PayKitContext } from '~/core/context';
import { createLogger } from '~/core/logger';
import { createDatabase, type PayKitDatabase } from '~/database/index';
import type { StripeRuntime } from '~/providers/provider';
import type { PayKitOptions } from '~/types/options';
import type { NormalizedSchema } from '~/types/schema';

export function getTestDb(): PayKitDatabase {
	return createDatabase(env.DB);
}

export function createMockStripeRuntime(): StripeRuntime {
	return {
		advanceTestClock: vi.fn(),
		attachPaymentMethod: vi.fn(),
		cancelSubscription: vi.fn(),
		createInvoice: vi.fn(),
		createPortalSession: vi.fn(),
		createSubscription: vi.fn(),
		createSubscriptionCheckout: vi.fn(),
		deleteCustomer: vi.fn(),
		detachPaymentMethod: vi.fn(),
		getTestClock: vi.fn(),
		handleWebhook: vi.fn(),
		listActiveSubscriptions: vi.fn().mockResolvedValue([]),
		resumeSubscription: vi.fn(),
		scheduleSubscriptionChange: vi.fn(),
		syncProduct: vi.fn(),
		updateSubscription: vi.fn(),
		upsertCustomer: vi.fn().mockResolvedValue({
			providerCustomer: { id: 'cus_test_123' },
		}),
	};
}

export function createTestContext(overrides?: Partial<PayKitContext>): PayKitContext {
	const database = getTestDb();
	const logger = createLogger('silent');
	const stripe = createMockStripeRuntime();

	const plans: NormalizedSchema = {
		features: [],
		planMap: new Map(),
		plans: [],
	};

	return {
		database,
		logger,
		options: {
			database: env.DB,
			provider: {
				id: 'stripe',
				kind: 'stripe',
				runtime: stripe,
				secretKey: 'sk_test_fake',
				webhookSecret: 'whsec_fake',
			},
		} satisfies PayKitOptions,
		plans,
		provider: {
			id: 'stripe',
			kind: 'stripe',
			runtime: stripe,
			secretKey: 'sk_test_fake',
			webhookSecret: 'whsec_fake',
		},
		stripe,
		...overrides,
	};
}
