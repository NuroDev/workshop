export const RouteTag = {
	ADMIN: 'Admin',
	ATTEMPTS: 'Attempts',
	PRODUCTS: 'Products',
	PROFILES: 'Profiles',
	SERVICE: 'Service',
} as const;

export const ProductMode = {
	AUTO: 'auto',
	CART: 'cart',
	NOTIFY: 'notify',
} as const;

export const ProductPriority = {
	HOT: 'hot',
	SLOW: 'slow',
} as const;

export const ProductState = {
	IN_STOCK: 'in_stock',
	OUT_OF_STOCK: 'out_of_stock',
	UNKNOWN: 'unknown',
} as const;

export const AttemptOutcome = {
	CART_FAIL: 'cart_fail',
	CART_SUCCESS: 'cart_success',
	CHECKOUT_FAIL: 'checkout_fail',
	CHECKOUT_SUCCESS: 'checkout_success',
	ERROR: 'error',
	STOCK_DETECTED: 'stock_detected',
	STOCK_MISSED: 'stock_missed',
} as const;

export const SiteSlug = {
	IMAX: 'imax',
	TICKETMASTER: 'ticketmaster',
} as const;

/** Default alarm interval (seconds) for hot-tier products. */
export const HOT_TIER_INTERVAL_SECONDS = 10;

/** Minimum permitted alarm interval (seconds). Floor prevents accidental cost blowups. */
export const MIN_INTERVAL_SECONDS = 3;

/** Maximum permitted alarm interval (seconds). */
export const MAX_INTERVAL_SECONDS = 3600;
