import type { StandardSchemaV1 } from '@standard-schema/spec';

import type {
	Bucket,
	ExecRoute,
	MultipleRouteConfig,
	RouteConfig,
	SingleRouteConfig,
	UploadErrorType,
	UploadHandler,
} from '~/types';
import { isFileTypeAllowed } from '~/utils/file-type';
import { generateDefaultKey } from '~/utils/slug';

// ─── Constants ───────────────────────────────────────────────────────────────

const DEFAULT_MAX_FILE_SIZE = 5_242_880; // 5MB
const DEFAULT_MAX_FILES = 3;

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Error thrown in `onBeforeUpload` to reject an upload with a custom message.
 */
export class RejectUpload extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'RejectUpload';
	}
}

/**
 * Define an upload route with validation and lifecycle callbacks.
 */
export function route<
	InterMetadata extends Record<string, unknown> = Record<string, unknown>,
	Schema extends StandardSchemaV1 | undefined = undefined,
>(config: RouteConfig<InterMetadata, Schema>): ExecRoute {
	return {
		_config: config as RouteConfig,
	};
}

/**
 * Create a request handler that validates uploads and stores files in R2.
 *
 * @example
 * ```ts
 * import { env } from 'cloudflare:workers';
 * import { createUploadHandler, route } from '@nurodev/better-r2-upload/server';
 *
 * export const upload = createUploadHandler(env.R2_BUCKET, {
 *     routes: {
 *         images: route({ fileTypes: ['image/*'], maxFileSize: 1024 * 1024 * 2 }),
 *     },
 * });
 * ```
 */
export function createUploadHandler<Routes extends Record<string, ExecRoute>>(
	bucket: Bucket,
	options: {
		/** Base path prefix for all R2 keys. Default: '' */
		keyPrefix?: string;
		routes: Routes;
	},
): UploadHandler<Routes> {
	const { keyPrefix = '', routes } = options;

	async function handleRequest(request: Request): Promise<Response> {
		if (request.method !== 'POST') {
			return errorResponse(405, 'invalid_request', 'Method not allowed.');
		}

		let formData: FormData;
		try {
			formData = await request.formData();
		} catch {
			return errorResponse(
				400,
				'invalid_request',
				'Invalid request body. Expected multipart/form-data.',
			);
		}

		const routeName = formData.get('route');
		if (typeof routeName !== 'string' || !routeName) {
			return errorResponse(
				400,
				'invalid_request',
				'Missing required "route" field.',
			);
		}

		if (!(routeName in routes)) {
			return errorResponse(
				400,
				'invalid_request',
				`Unknown upload route: "${routeName}".`,
			);
		}

		const routeConfig = routes[routeName]!._config;
		const files = formData
			.getAll('files')
			.filter((entry): entry is File => entry instanceof File);

		if (files.length === 0) {
			return errorResponse(400, 'no_files', 'No files provided.');
		}

		// ── Validate file count ──────────────────────────────────────────

		if (routeConfig.multipleFiles) {
			const maxFiles = routeConfig.maxFiles ?? DEFAULT_MAX_FILES;
			if (files.length > maxFiles) {
				return errorResponse(
					400,
					'too_many_files',
					`Too many files. Maximum is ${String(maxFiles)}.`,
				);
			}
		} else if (files.length > 1) {
			return errorResponse(
				400,
				'too_many_files',
				'This route only accepts a single file.',
			);
		}

		// ── Validate file sizes and types ────────────────────────────────

		const maxFileSize = routeConfig.maxFileSize ?? DEFAULT_MAX_FILE_SIZE;
		const allowedTypes = routeConfig.fileTypes ?? [];

		for (const file of files) {
			if (file.size > maxFileSize) {
				return errorResponse(
					400,
					'file_too_large',
					`File "${file.name}" exceeds maximum size of ${formatBytes(maxFileSize)}.`,
				);
			}

			if (!isFileTypeAllowed(file.type, allowedTypes)) {
				return errorResponse(
					400,
					'invalid_file_type',
					`File "${file.name}" has disallowed type "${file.type}".`,
				);
			}
		}

		// ── Validate client metadata ─────────────────────────────────────

		let clientMetadata: unknown;
		const rawMetadata = formData.get('metadata');
		if (typeof rawMetadata === 'string' && rawMetadata) {
			try {
				clientMetadata = JSON.parse(rawMetadata);
			} catch {
				return errorResponse(400, 'invalid_request', 'Invalid metadata JSON.');
			}
		}

		if (routeConfig.clientMetadataSchema) {
			const result = await validateSchema(
				routeConfig.clientMetadataSchema,
				clientMetadata,
			);
			if (!result.success) {
				return errorResponse(
					400,
					'invalid_request',
					`Invalid metadata: ${result.error}`,
				);
			}
			clientMetadata = result.data;
		}

		// ── onBeforeUpload callback ──────────────────────────────────────

		const fileInfos = files.map((f) => ({
			name: f.name,
			size: f.size,
			type: f.type,
		}));

		let generateKey:
			| ((file: {
					name: string;
					size: number;
					type: string;
			  }) => string | Promise<string>)
			| undefined;
		let interMetadata: Record<string, unknown> = {};

		if (routeConfig.onBeforeUpload) {
			try {
				const beforeData = routeConfig.multipleFiles
					? { clientMetadata, files: fileInfos, req: request }
					: { clientMetadata, file: fileInfos[0]!, req: request };

				const beforeResult = await (
					routeConfig.onBeforeUpload as (data: unknown) => unknown
				)(beforeData);

				if (beforeResult && typeof beforeResult === 'object') {
					const result = beforeResult as {
						generateKey?: typeof generateKey;
						metadata?: Record<string, unknown>;
					};
					if (result.generateKey) generateKey = result.generateKey;
					if (result.metadata) interMetadata = result.metadata;
				}
			} catch (err) {
				if (err instanceof RejectUpload) {
					return errorResponse(400, 'rejected', err.message);
				}
				throw err;
			}
		}

		// ── Upload files to R2 ───────────────────────────────────────────

		const uploadedFiles: Array<{
			key: string;
			name: string;
			size: number;
			type: string;
		}> = [];

		try {
			for (const file of files) {
				const key = generateKey
					? await generateKey({
							name: file.name,
							size: file.size,
							type: file.type,
						})
					: generateDefaultKey(file.name, keyPrefix);

				await bucket.put(key, file.stream(), {
					httpMetadata: { contentType: file.type },
				});

				uploadedFiles.push({
					key,
					name: file.name,
					size: file.size,
					type: file.type,
				});
			}
		} catch {
			return errorResponse(
				500,
				'upload_failed',
				'Failed to upload file to storage.',
			);
		}

		// ── onAfterUpload callback ───────────────────────────────────────

		let serverMetadata: Record<string, unknown> = {};

		if (routeConfig.onAfterUpload) {
			try {
				const afterData = routeConfig.multipleFiles
					? {
							clientMetadata,
							files: uploadedFiles,
							metadata: interMetadata,
							req: request,
						}
					: {
							clientMetadata,
							file: uploadedFiles[0]!,
							metadata: interMetadata,
							req: request,
						};

				const afterResult = await (
					routeConfig.onAfterUpload as (data: unknown) => unknown
				)(afterData);

				if (
					afterResult &&
					typeof afterResult === 'object' &&
					'metadata' in afterResult &&
					afterResult.metadata
				) {
					serverMetadata = afterResult.metadata as Record<string, unknown>;
				}
			} catch (err) {
				if (err instanceof RejectUpload) {
					return errorResponse(400, 'rejected', err.message);
				}
				throw err;
			}
		}

		// ── Success response ─────────────────────────────────────────────

		return Response.json(
			{
				files: uploadedFiles,
				metadata: serverMetadata,
			},
			{ status: 200 },
		);
	}

	return {
		_routes: routes,
		fetch: handleRequest,
	} as UploadHandler<Routes>;
}

// ─── Re-exports ──────────────────────────────────────────────────────────────

export type {
	Bucket,
	ExecRoute,
	FileInfo,
	MultipleRouteConfig,
	RouteConfig,
	SingleRouteConfig,
	UploadHandler,
} from '~/types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function errorResponse(status: number, type: UploadErrorType, message: string): Response {
	return Response.json({ error: { message, type } }, { status });
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${String(bytes)}B`;
	if (bytes < 1_048_576) return `${String(Math.round(bytes / 1024))}KB`;
	return `${String(Math.round(bytes / 1_048_576))}MB`;
}

async function validateSchema(
	schema: StandardSchemaV1,
	data: unknown,
): Promise<{ data: unknown; success: true } | { error: string; success: false }> {
	const result = await schema['~standard'].validate(data);

	if (result.issues) {
		const firstIssue = result.issues[0];
		const message = firstIssue?.message ?? 'Validation failed';
		return { error: message, success: false };
	}

	return { data: result.value, success: true };
}
