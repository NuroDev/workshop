import { createDatabase, type PayKitDatabase } from '~/database/index';
import type { StripeProviderConfig, StripeRuntime } from '~/providers/provider';
import type { PayKitOptions } from '~/types/options';
import { normalizeSchema, type NormalizedSchema } from '~/types/schema';

import { PayKitError } from './errors';
import { createLogger, type PayKitLogger } from './logger';

export interface PayKitContext {
	database: PayKitDatabase;
	logger: PayKitLogger;
	options: PayKitOptions;
	plans: NormalizedSchema;
	provider: StripeProviderConfig;
	stripe: StripeRuntime;
}

export async function createContext(
	options: PayKitOptions,
	stripeRuntime: StripeRuntime,
): Promise<PayKitContext> {
	if (!options.provider) {
		throw new PayKitError('PROVIDER_ERROR', 'Provider configuration is required');
	}

	if (options.basePath && !options.basePath.startsWith('/')) {
		throw new PayKitError(
			'INVALID_REQUEST',
			`basePath must start with "/", received "${options.basePath}"`,
		);
	}

	const database = createDatabase(options.database);
	const plans = await normalizeSchema(options.plans);
	const logger = createLogger(options.logging?.level);

	return {
		database,
		logger,
		options,
		plans,
		provider: options.provider,
		stripe: stripeRuntime,
	};
}
