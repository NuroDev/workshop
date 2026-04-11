import type { StandardSchemaV1 } from '@standard-schema/spec';

// ─── Bucket (minimal R2Bucket-compatible interface) ──────────────────────────

/**
 * Minimal interface matching R2Bucket's `put` method.
 * Accepts a real `R2Bucket` binding without requiring `@cloudflare/workers-types`.
 */
export interface Bucket {
	put(
		key: string,
		value: ReadableStream | ArrayBuffer | ArrayBufferView | string | null | Blob,
		options?: { httpMetadata?: { contentType?: string } | Headers },
	): Promise<unknown>;
}

// ─── Upload Error ────────────────────────────────────────────────────────────

export type UploadErrorType =
	| 'aborted'
	| 'file_too_large'
	| 'invalid_file_type'
	| 'invalid_request'
	| 'no_files'
	| 'rejected'
	| 'too_many_files'
	| 'unknown'
	| 'upload_failed';

export interface UploadErrorResponse {
	error: {
		message: string;
		type: UploadErrorType;
	};
}

// ─── File Info ───────────────────────────────────────────────────────────────

export interface FileInfo {
	key: string;
	name: string;
	size: number;
	type: string;
}

// ─── Upload Result ───────────────────────────────────────────────────────────

export interface UploadResult {
	files: Array<FileInfo>;
	metadata: Record<string, unknown>;
}

// ─── Route Config ────────────────────────────────────────────────────────────

type InferSchemaOutput<T> = T extends StandardSchemaV1<infer _, infer O> ? O : never;

type ClientMetadata<T> = T extends StandardSchemaV1
	? InferSchemaOutput<T>
	: Record<string, unknown> | undefined;

interface BeforeUploadData<
	_Multiple extends boolean,
	Schema extends StandardSchemaV1 | undefined,
> {
	clientMetadata: ClientMetadata<Schema>;
	req: Request;
}

interface BeforeUploadDataSingle<
	Schema extends StandardSchemaV1 | undefined,
> extends BeforeUploadData<false, Schema> {
	file: { name: string; size: number; type: string };
}

interface BeforeUploadDataMultiple<
	Schema extends StandardSchemaV1 | undefined,
> extends BeforeUploadData<true, Schema> {
	files: Array<{ name: string; size: number; type: string }>;
}

interface AfterUploadData<
	_Multiple extends boolean,
	InterMetadata extends Record<string, unknown>,
	Schema extends StandardSchemaV1 | undefined,
> {
	clientMetadata: ClientMetadata<Schema>;
	metadata: InterMetadata;
	req: Request;
}

interface AfterUploadDataSingle<
	InterMetadata extends Record<string, unknown>,
	Schema extends StandardSchemaV1 | undefined,
> extends AfterUploadData<false, InterMetadata, Schema> {
	file: FileInfo;
}

interface AfterUploadDataMultiple<
	InterMetadata extends Record<string, unknown>,
	Schema extends StandardSchemaV1 | undefined,
> extends AfterUploadData<true, InterMetadata, Schema> {
	files: Array<FileInfo>;
}

interface BeforeUploadResult<InterMetadata extends Record<string, unknown>> {
	generateKey?: (file: {
		name: string;
		size: number;
		type: string;
	}) => string | Promise<string>;
	metadata?: InterMetadata;
}

interface AfterUploadResult {
	metadata?: Record<string, unknown>;
}

interface RouteConfigBase<
	_InterMetadata extends Record<string, unknown>,
	Schema extends StandardSchemaV1 | undefined,
> {
	/** Zod or Standard Schema for validating client-sent metadata */
	clientMetadataSchema?: Schema;
	/** Allowed MIME types. Supports wildcards like `image/*`. Default: all types */
	fileTypes?: Array<string>;
	/** Maximum file size in bytes. Default: 5MB (5_242_880) */
	maxFileSize?: number;
}

export interface SingleRouteConfig<
	InterMetadata extends Record<string, unknown> = Record<string, unknown>,
	Schema extends StandardSchemaV1 | undefined = undefined,
> extends RouteConfigBase<InterMetadata, Schema> {
	multipleFiles?: false;
	onAfterUpload?: (
		data: AfterUploadDataSingle<InterMetadata, Schema>,
	) => AfterUploadResult | Promise<AfterUploadResult> | Promise<void> | void;
	onBeforeUpload?: (
		data: BeforeUploadDataSingle<Schema>,
	) =>
		| BeforeUploadResult<InterMetadata>
		| Promise<BeforeUploadResult<InterMetadata>>
		| Promise<void>
		| void;
}

export interface MultipleRouteConfig<
	InterMetadata extends Record<string, unknown> = Record<string, unknown>,
	Schema extends StandardSchemaV1 | undefined = undefined,
> extends RouteConfigBase<InterMetadata, Schema> {
	/** Maximum number of files. Default: 3 */
	maxFiles?: number;
	multipleFiles: true;
	onAfterUpload?: (
		data: AfterUploadDataMultiple<InterMetadata, Schema>,
	) => AfterUploadResult | Promise<AfterUploadResult> | Promise<void> | void;
	onBeforeUpload?: (
		data: BeforeUploadDataMultiple<Schema>,
	) =>
		| BeforeUploadResult<InterMetadata>
		| Promise<BeforeUploadResult<InterMetadata>>
		| Promise<void>
		| void;
}

export type RouteConfig<
	InterMetadata extends Record<string, unknown> = Record<string, unknown>,
	Schema extends StandardSchemaV1 | undefined = undefined,
> = MultipleRouteConfig<InterMetadata, Schema> | SingleRouteConfig<InterMetadata, Schema>;

// ─── Exec Route (internal, returned by route()) ─────────────────────────────

export interface ExecRoute {
	_config: RouteConfig;
}

// ─── Upload Handler ──────────────────────────────────────────────────────────

export interface UploadHandler<
	Routes extends Record<string, ExecRoute> = Record<string, ExecRoute>,
> {
	/** Standard fetch handler */
	fetch: (request: Request) => Promise<Response>;
	/** Phantom property for type inference of route names */
	_routes: Routes;
}

// ─── Client Types ────────────────────────────────────────────────────────────

export type InferRoutes<T> =
	T extends UploadHandler<infer R> ? Extract<keyof R, string> : string;

export interface UploadParams<Route extends string = string> {
	/** Server endpoint URL. Default: '/api/upload' */
	api?: string;
	/** Custom request credentials */
	credentials?: RequestCredentials;
	/** Custom headers to send with the request */
	headers?: HeadersInit;
	/** Optional metadata to send to the server */
	metadata?: Record<string, unknown>;
	/** Progress callback (0-1) */
	onProgress?: (progress: number) => void;
	/** Upload route name */
	route: Route;
	/** AbortSignal for cancellation */
	signal?: AbortSignal;
}

export interface UploadFileParams<
	Route extends string = string,
> extends UploadParams<Route> {
	file: File;
}

export interface UploadFilesParams<
	Route extends string = string,
> extends UploadParams<Route> {
	files: Array<File> | FileList;
}
