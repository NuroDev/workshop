import type { PayKitInstance } from '~/types/instance';

export interface PayKitClientOptions {
	baseURL?: string;
}

type ClientMethod<TInput, TResult> = (input: TInput) => Promise<TResult>;

// Infer client API from instance — omits server-only methods
type PayKitClientAPI<TInstance extends PayKitInstance> = {
	[K in keyof TInstance as K extends 'check' | 'customerPortal' | 'report' | 'subscribe'
		? K
		: never]: TInstance[K] extends (input: infer TInput) => Promise<infer TResult>
		? ClientMethod<Omit<TInput & object, 'customerId'>, TResult>
		: never;
};

/**
 * Create a type-safe client for calling PayKit API endpoints from the frontend.
 *
 * Uses a Proxy to convert method names to kebab-case route paths.
 *
 * @example
 * ```ts
 * const client = createPayKitClient<typeof paykit>({ baseURL: '/paykit/api' });
 * const result = await client.subscribe({ planId: 'pro', successUrl: '/success' });
 * ```
 */
export function createPayKitClient<TInstance extends PayKitInstance = PayKitInstance>(
	options?: PayKitClientOptions,
): PayKitClientAPI<TInstance> {
	const baseURL = options?.baseURL ?? '/paykit/api';

	function createProxy(path: Array<string> = []): unknown {
		return new Proxy(function () {}, {
			apply: async (_target, _thisArg, args) => {
				const routePath = `/${path
					.map((s) => s.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`))
					.join('/')}`;

				const body = (args[0] as Record<string, unknown> | undefined) ?? {};

				const res = await fetch(`${baseURL}${routePath}`, {
					body: JSON.stringify(body),
					credentials: 'include',
					headers: { 'Content-Type': 'application/json' },
					method: 'POST',
				});

				if (!res.ok) {
					const errorBody = await res.json().catch(() => null);
					throw new Error(
						(errorBody as Record<string, string> | null)?.message ??
							`PayKit API error: ${res.status}`,
					);
				}

				return res.json();
			},
			get(_target, prop) {
				if (typeof prop !== 'string') return undefined;
				if (prop === 'then' || prop === 'catch' || prop === 'finally')
					return undefined;
				return createProxy([...path, prop]);
			},
		});
	}

	return createProxy() as PayKitClientAPI<TInstance>;
}
