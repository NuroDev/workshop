export const PAYKIT_ERROR_CODES = {
	CHECKOUT_FAILED: {
		code: 'CHECKOUT_FAILED',
		message: 'Failed to create checkout session',
		status: 500,
	},
	CUSTOMER_ALREADY_EXISTS: {
		code: 'CUSTOMER_ALREADY_EXISTS',
		message: 'Customer already exists',
		status: 409,
	},
	CUSTOMER_NOT_FOUND: {
		code: 'CUSTOMER_NOT_FOUND',
		message: 'Customer not found',
		status: 404,
	},
	DATABASE_ERROR: {
		code: 'DATABASE_ERROR',
		message: 'Database error',
		status: 500,
	},
	ENTITLEMENT_EXCEEDED: {
		code: 'ENTITLEMENT_EXCEEDED',
		message: 'Entitlement limit exceeded',
		status: 403,
	},
	ENTITLEMENT_NOT_FOUND: {
		code: 'ENTITLEMENT_NOT_FOUND',
		message: 'Entitlement not found',
		status: 404,
	},
	FEATURE_NOT_FOUND: {
		code: 'FEATURE_NOT_FOUND',
		message: 'Feature not found',
		status: 404,
	},
	IDENTIFICATION_FAILED: {
		code: 'IDENTIFICATION_FAILED',
		message: 'Failed to identify customer',
		status: 401,
	},
	INTERNAL_ERROR: {
		code: 'INTERNAL_ERROR',
		message: 'Internal error',
		status: 500,
	},
	INVALID_PLAN: {
		code: 'INVALID_PLAN',
		message: 'Invalid plan',
		status: 400,
	},
	INVALID_REQUEST: {
		code: 'INVALID_REQUEST',
		message: 'Invalid request',
		status: 400,
	},
	PLAN_NOT_FOUND: {
		code: 'PLAN_NOT_FOUND',
		message: 'Plan not found',
		status: 404,
	},
	PRODUCT_NOT_FOUND: {
		code: 'PRODUCT_NOT_FOUND',
		message: 'Product not found',
		status: 404,
	},
	PROVIDER_ERROR: {
		code: 'PROVIDER_ERROR',
		message: 'Provider error',
		status: 500,
	},
	SUBSCRIPTION_NOT_FOUND: {
		code: 'SUBSCRIPTION_NOT_FOUND',
		message: 'Subscription not found',
		status: 404,
	},
	WEBHOOK_ERROR: {
		code: 'WEBHOOK_ERROR',
		message: 'Webhook processing error',
		status: 500,
	},
	WEBHOOK_SIGNATURE_INVALID: {
		code: 'WEBHOOK_SIGNATURE_INVALID',
		message: 'Invalid webhook signature',
		status: 401,
	},
} as const;

export type PayKitErrorCode = keyof typeof PAYKIT_ERROR_CODES;
