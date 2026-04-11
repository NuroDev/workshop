import type { LogLevel } from '~/core/logger';
import type { StripeProviderConfig } from '~/providers/provider';

import type { PayKitPlansModule } from './schema';

export interface PayKitLoggingOptions {
	level?: LogLevel;
}

export interface PayKitTestingOptions {
	enabled: true;
}

export interface PayKitOptions {
	/** Base URL path for the PayKit API handler (default: "/paykit") */
	basePath?: string;
	/** Cloudflare D1 database binding */
	database: D1Database;
	/** Identify the current customer from a request */
	identify?: (request: Request) => Promise<{
		customerId: string;
		email?: string;
		name?: string;
	} | null>;
	/** Logging options */
	logging?: PayKitLoggingOptions;
	/** Plan definitions */
	plans?: PayKitPlansModule;
	/** Payment provider configuration */
	provider: StripeProviderConfig;
	/** Enable testing features (test clocks, etc.) */
	testing?: PayKitTestingOptions;
}
