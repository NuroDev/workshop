import { Result } from 'better-result';
import { env } from 'cloudflare:workers';

const CF_API_BASE = 'https://api.cloudflare.com/client/v4';

interface CloudflareApiResponse<T = unknown> {
	errors: Array<{ code: number; message: string }>;
	messages: Array<string>;
	result: T;
	success: boolean;
}

interface DeployWorkerParams {
	bindings: Array<WorkerBinding>;
	envVars: Record<string, string>;
	script: string;
	scriptName: string;
	secrets: Record<string, string>;
}

type WorkerBinding =
	| { bucket_name: string; name: string; type: 'r2_bucket' }
	| { class_name: string; name: string; type: 'durable_object_namespace' };

function getHeaders(): HeadersInit {
	return {
		Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
	};
}

function getAccountUrl(path: string): string {
	return `${CF_API_BASE}/accounts/${env.CLOUDFLARE_ACCOUNT_ID}${path}`;
}

/**
 * Deploy a worker script to the `pds-workers` dispatch namespace.
 */
export async function deployDispatchWorker(
	params: DeployWorkerParams,
): Promise<Result<void, Error>> {
	const { bindings, envVars, script, scriptName, secrets } = params;

	const allBindings: Array<Record<string, unknown>> = [
		...Object.entries(envVars).map(([name, text]) => ({
			name,
			text,
			type: 'plain_text',
		})),
		...Object.entries(secrets).map(([name, text]) => ({
			name,
			text,
			type: 'secret_text',
		})),
		...bindings,
	];

	const metadata = {
		bindings: allBindings,
		compatibility_date: '2026-04-03',
		compatibility_flags: ['nodejs_compat'],
		main_module: 'worker.js',
		migrations: {
			new_sqlite_classes: ['AccountDurableObject'],
			tag: 'v1',
		},
	};

	const formData = new FormData();
	formData.append(
		'worker.js',
		new Blob([script], { type: 'application/javascript+module' }),
		'worker.js',
	);
	formData.append(
		'metadata',
		new Blob([JSON.stringify(metadata)], { type: 'application/json' }),
	);

	return Result.tryPromise(async () => {
		const response = await fetch(
			getAccountUrl(
				`/workers/dispatch/namespaces/pds-workers/scripts/${scriptName}`,
			),
			{
				body: formData,
				headers: getHeaders(),
				method: 'PUT',
			},
		);

		if (!response.ok) {
			const body = (await response.json()) as CloudflareApiResponse;
			const message = body.errors.map((e) => e.message).join(', ');
			throw new Error(
				`Failed to deploy dispatch worker "${scriptName}": ${message}`,
			);
		}
	});
}

/**
 * Delete a worker script from the dispatch namespace.
 */
export async function deleteDispatchWorker(
	scriptName: string,
): Promise<Result<void, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(
			getAccountUrl(
				`/workers/dispatch/namespaces/pds-workers/scripts/${scriptName}`,
			),
			{
				headers: getHeaders(),
				method: 'DELETE',
			},
		);

		if (!response.ok) {
			const body = (await response.json()) as CloudflareApiResponse;
			const message = body.errors.map((e) => e.message).join(', ');
			throw new Error(
				`Failed to delete dispatch worker "${scriptName}": ${message}`,
			);
		}
	});
}

/**
 * Create a new R2 bucket for a tenant.
 */
export async function createR2Bucket(
	bucketName: string,
	locationHint?: string,
): Promise<Result<void, Error>> {
	return Result.tryPromise(async () => {
		const body: Record<string, string> = { name: bucketName };
		if (locationHint && locationHint !== 'auto') {
			body.locationHint = locationHint;
		}

		const response = await fetch(getAccountUrl('/r2/buckets'), {
			body: JSON.stringify(body),
			headers: {
				...getHeaders(),
				'Content-Type': 'application/json',
			},
			method: 'POST',
		});

		if (!response.ok) {
			const data = (await response.json()) as CloudflareApiResponse;
			const message = data.errors.map((e) => e.message).join(', ');
			throw new Error(`Failed to create R2 bucket "${bucketName}": ${message}`);
		}
	});
}

/**
 * Delete an R2 bucket.
 */
export async function deleteR2Bucket(bucketName: string): Promise<Result<void, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(getAccountUrl(`/r2/buckets/${bucketName}`), {
			headers: getHeaders(),
			method: 'DELETE',
		});

		if (!response.ok) {
			const body = (await response.json()) as CloudflareApiResponse;
			const message = body.errors.map((e) => e.message).join(', ');
			throw new Error(`Failed to delete R2 bucket "${bucketName}": ${message}`);
		}
	});
}

/**
 * Create a custom hostname via Cloudflare for SaaS.
 */
export async function createCustomHostname(
	zoneId: string,
	hostname: string,
): Promise<Result<string, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(`${CF_API_BASE}/zones/${zoneId}/custom_hostnames`, {
			body: JSON.stringify({
				hostname,
				ssl: {
					method: 'txt',
					type: 'dv',
				},
			}),
			headers: {
				...getHeaders(),
				'Content-Type': 'application/json',
			},
			method: 'POST',
		});

		if (!response.ok) {
			const data = (await response.json()) as CloudflareApiResponse;
			const message = data.errors.map((e) => e.message).join(', ');
			throw new Error(`Failed to create custom hostname "${hostname}": ${message}`);
		}

		const data = (await response.json()) as CloudflareApiResponse<{ id: string }>;
		return data.result.id;
	});
}

/**
 * Delete a custom hostname.
 */
export async function deleteCustomHostname(
	zoneId: string,
	hostnameId: string,
): Promise<Result<void, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(
			`${CF_API_BASE}/zones/${zoneId}/custom_hostnames/${hostnameId}`,
			{
				headers: getHeaders(),
				method: 'DELETE',
			},
		);

		if (!response.ok) {
			const body = (await response.json()) as CloudflareApiResponse;
			const message = body.errors.map((e) => e.message).join(', ');
			throw new Error(
				`Failed to delete custom hostname "${hostnameId}": ${message}`,
			);
		}
	});
}
