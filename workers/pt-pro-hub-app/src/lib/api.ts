import { env } from 'cloudflare:workers';

interface ApiResponse<T> {
	cursor?: string | null;
	data: T | null;
	error: { message: string } | null;
}

interface ApiClientOptions {
	body?: unknown;
	headers?: Record<string, string>;
	method?: string;
}

/**
 * Server-side API client for calling the pt-pro-hub-api worker.
 * Automatically includes the tenant slug header for local dev.
 */
export async function apiClient<T>(
	path: string,
	options: ApiClientOptions = {},
): Promise<ApiResponse<T>> {
	const baseUrl = env.API_BASE_URL ?? 'http://localhost:8787';
	const url = `${baseUrl}/v1${path}`;

	const res = await fetch(url, {
		body: options.body ? JSON.stringify(options.body) : undefined,
		headers: {
			'Content-Type': 'application/json',
			// TODO: Resolve tenant slug from subdomain in production
			'X-Tenant-Slug': 'default',
			...options.headers,
		},
		method: options.method ?? 'GET',
	});

	return res.json() as Promise<ApiResponse<T>>;
}

export type { ApiResponse };
