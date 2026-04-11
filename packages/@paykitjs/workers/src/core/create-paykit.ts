import {
	deleteCustomerSchema,
	getCustomerSchema,
	listCustomersSchema,
	upsertCustomerSchema,
} from '~/customer/customer.api';
import {
	getCustomerById,
	getCustomerWithDetails,
	getProviderCustomerId,
	hardDeleteCustomer,
	listCustomers,
	syncCustomerWithDefaults,
} from '~/customer/customer.service';
import { checkSchema } from '~/entitlement/entitlement.api';
import { reportSchema } from '~/entitlement/entitlement.api';
import { checkEntitlement, reportEntitlement } from '~/entitlement/entitlement.service';
import { dryRunSyncProducts } from '~/product/product-sync.service';
import type { StripeRuntime } from '~/providers/provider';
import { customerPortalSchema, subscribeSchema } from '~/subscription/subscription.api';
import { subscribeToPlan } from '~/subscription/subscription.service';
import type { PayKitInstance } from '~/types/instance';
import type { PayKitOptions } from '~/types/options';
import { handleWebhookSchema } from '~/webhook/webhook.api';
import { handleWebhook } from '~/webhook/webhook.service';

import { createContext, type PayKitContext } from './context';
import { PayKitError } from './errors';

const PAYKIT_INSTANCE_SYMBOL = Symbol.for('paykit.instance');

export function isPayKitInstance(value: unknown): value is PayKitInstance {
	return (
		value !== null &&
		typeof value === 'object' &&
		(value as Record<PropertyKey, unknown>)[PAYKIT_INSTANCE_SYMBOL] === true
	);
}

export function createPayKit<const TOptions extends PayKitOptions>(
	options: TOptions,
): PayKitInstance<TOptions> {
	let contextPromise: Promise<PayKitContext> | undefined;

	function getContext(): Promise<PayKitContext> {
		contextPromise ??= initContext(options);
		return contextPromise;
	}

	const paykit = {
		get $context() {
			return getContext();
		},

		$infer: undefined as never,

		async check(input) {
			const ctx = await getContext();
			const parsed = checkSchema.parse(input);
			const result = await checkEntitlement(ctx.database, {
				customerId: parsed.customerId,
				featureId: parsed.featureId,
				required: parsed.amount,
			});
			return {
				access: result.allowed,
				balance: result.balance?.remaining ?? null,
				limit: result.balance?.limit ?? null,
			};
		},

		async customerPortal(input) {
			const ctx = await getContext();
			const parsed = customerPortalSchema.parse(input);
			const customerRow = await getCustomerById(ctx.database, parsed.customerId);
			if (!customerRow) throw new PayKitError('CUSTOMER_NOT_FOUND');

			const providerCustomerId = getProviderCustomerId(
				customerRow,
				ctx.provider.id,
			);
			if (!providerCustomerId)
				throw new PayKitError(
					'CUSTOMER_NOT_FOUND',
					'Customer has no provider mapping',
				);

			const result = await ctx.stripe.createPortalSession({
				providerCustomerId,
				returnUrl: parsed.returnUrl,
			});
			return { url: result.url };
		},

		async deleteCustomer(input) {
			const ctx = await getContext();
			const parsed = deleteCustomerSchema.parse(input);
			await hardDeleteCustomer(ctx, parsed.customerId);
		},

		async getCustomer(input) {
			const ctx = await getContext();
			const parsed = getCustomerSchema.parse(input);
			return getCustomerWithDetails(ctx, parsed.customerId);
		},

		async handleWebhook(input) {
			const ctx = await getContext();
			const parsed = handleWebhookSchema.parse(input);
			await handleWebhook(ctx, parsed);
		},

		async handler(request: Request): Promise<Response> {
			const ctx = await getContext();
			const basePath = options.basePath ?? '/paykit';
			const url = new URL(request.url);
			const path = url.pathname.replace(`${basePath}/api`, '');
			const method = request.method;

			try {
				const result = await routeRequest(ctx, options, method, path, request);
				return new Response(JSON.stringify(result), {
					headers: { 'content-type': 'application/json' },
					status: 200,
				});
			} catch (error) {
				if (error instanceof PayKitError) {
					return new Response(JSON.stringify(error.toJSON()), {
						headers: { 'content-type': 'application/json' },
						status: error.status,
					});
				}
				return new Response(
					JSON.stringify({
						code: 'INTERNAL_ERROR',
						message: 'Internal server error',
					}),
					{ headers: { 'content-type': 'application/json' }, status: 500 },
				);
			}
		},

		async listCustomers(input) {
			const ctx = await getContext();
			const parsed = listCustomersSchema.parse(input);
			return listCustomers(ctx, parsed);
		},

		options,

		async report(input) {
			const ctx = await getContext();
			const parsed = reportSchema.parse(input);
			const result = await reportEntitlement(ctx.database, {
				amount: parsed.amount,
				customerId: parsed.customerId,
				featureId: parsed.featureId,
			});
			return {
				balance: result.balance?.remaining ?? null,
				success: result.success,
			};
		},

		async subscribe(input) {
			const ctx = await getContext();
			const parsed = subscribeSchema.parse(input);
			return subscribeToPlan(ctx, parsed);
		},

		async upsertCustomer(input) {
			const ctx = await getContext();
			const parsed = upsertCustomerSchema.parse(input);
			return syncCustomerWithDefaults(ctx, parsed);
		},
	} satisfies PayKitInstance<TOptions>;

	Object.defineProperty(paykit, PAYKIT_INSTANCE_SYMBOL, {
		configurable: false,
		enumerable: false,
		value: true,
		writable: false,
	});

	return paykit;
}

async function initContext(options: PayKitOptions): Promise<PayKitContext> {
	const stripeRuntime: StripeRuntime =
		options.provider.runtime ??
		(await import('~/providers/stripe').then((m) =>
			m.createStripeRuntime(options.provider),
		));
	const ctx = await createContext(options, stripeRuntime);

	// Dev: check plan sync status
	try {
		const results = await dryRunSyncProducts(ctx);
		const outOfSync = results.filter((r) => r.action !== 'unchanged');
		if (outOfSync.length > 0) {
			ctx.logger.warn(
				`${outOfSync.length} plan(s) out of sync: ${outOfSync.map((r) => r.id).join(', ')}. Run product sync to update.`,
			);
		}
	} catch {
		ctx.logger.debug('Skipped plan sync check (database may not be initialized yet)');
	}

	return ctx;
}

async function routeRequest(
	ctx: PayKitContext,
	options: PayKitOptions,
	method: string,
	path: string,
	request: Request,
): Promise<unknown> {
	// Identify customer from request if identify function is configured
	const identify = options.identify;

	if (method === 'POST') {
		const body = (await request.json()) as Record<string, unknown>;

		switch (path) {
			case '/subscribe': {
				let customerId = body.customerId as string | undefined;
				if (!customerId && identify) {
					const identified = await identify(request);
					customerId = identified?.customerId;
				}
				if (!customerId) throw new PayKitError('IDENTIFICATION_FAILED');
				const parsed = subscribeSchema.parse({ ...body, customerId });
				return subscribeToPlan(ctx, parsed);
			}

			case '/customer-portal': {
				let customerId = body.customerId as string | undefined;
				if (!customerId && identify) {
					const identified = await identify(request);
					customerId = identified?.customerId;
				}
				if (!customerId) throw new PayKitError('IDENTIFICATION_FAILED');
				const customerRow = await getCustomerById(ctx.database, customerId);
				if (!customerRow) throw new PayKitError('CUSTOMER_NOT_FOUND');
				const providerCustomerId = getProviderCustomerId(
					customerRow,
					ctx.provider.id,
				);
				if (!providerCustomerId) throw new PayKitError('CUSTOMER_NOT_FOUND');
				const parsed = customerPortalSchema.parse({ ...body, customerId });
				const result = await ctx.stripe.createPortalSession({
					providerCustomerId,
					returnUrl: parsed.returnUrl,
				});
				return { url: result.url };
			}

			case '/upsert-customer':
				return syncCustomerWithDefaults(ctx, upsertCustomerSchema.parse(body));

			case '/delete-customer': {
				const parsed = deleteCustomerSchema.parse(body);
				await hardDeleteCustomer(ctx, parsed.customerId);
				return { success: true };
			}

			case '/list-customers':
				return listCustomers(ctx, listCustomersSchema.parse(body));

			case '/check': {
				let customerId = body.customerId as string | undefined;
				if (!customerId && identify) {
					const identified = await identify(request);
					customerId = identified?.customerId;
				}
				if (!customerId) throw new PayKitError('IDENTIFICATION_FAILED');
				const parsed = checkSchema.parse({ ...body, customerId });
				const result = await checkEntitlement(ctx.database, {
					customerId: parsed.customerId,
					featureId: parsed.featureId,
					required: parsed.amount,
				});
				return {
					access: result.allowed,
					balance: result.balance?.remaining ?? null,
					limit: result.balance?.limit ?? null,
				};
			}

			case '/report': {
				let customerId = body.customerId as string | undefined;
				if (!customerId && identify) {
					const identified = await identify(request);
					customerId = identified?.customerId;
				}
				if (!customerId) throw new PayKitError('IDENTIFICATION_FAILED');
				const parsed = reportSchema.parse({ ...body, customerId });
				const result = await reportEntitlement(ctx.database, {
					amount: parsed.amount,
					customerId: parsed.customerId,
					featureId: parsed.featureId,
				});
				return {
					balance: result.balance?.remaining ?? null,
					success: result.success,
				};
			}

			default:
				break;
		}
	}

	if (method === 'GET') {
		const url = new URL(request.url);

		switch (path) {
			case '/get-customer': {
				const customerId = url.searchParams.get('customerId');
				if (!customerId)
					throw new PayKitError('INVALID_REQUEST', 'customerId is required');
				return getCustomerWithDetails(ctx, customerId);
			}

			default:
				break;
		}
	}

	// Webhook routes: POST /webhook/:providerId
	if (method === 'POST' && path.startsWith('/webhook/')) {
		const providerId = path.replace('/webhook/', '');
		const body = await request.text();
		const headers: Record<string, string> = {};
		request.headers.forEach((value, key) => {
			headers[key] = value;
		});
		await handleWebhook(ctx, { body, headers, providerId });
		return { received: true };
	}

	throw new PayKitError('INVALID_REQUEST', `Unknown route: ${method} ${path}`);
}
