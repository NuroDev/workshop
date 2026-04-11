import { useCallback, useRef, useState } from 'react';
import type {
	FileInfo,
	InferRoutes,
	UploadErrorType,
	UploadFileParams,
	UploadFilesParams,
	UploadHandler,
	UploadResult,
} from '~/types';

// ─── Upload Error ────────────────────────────────────────────────────────────

export class UploadError extends Error {
	type: UploadErrorType;

	constructor(type: UploadErrorType, message: string) {
		super(message);
		this.name = 'UploadError';
		this.type = type;
	}
}

// ─── Core Upload Functions (framework-agnostic) ─────────────────────────────

const DEFAULT_API = '/api/upload';

/**
 * Upload a single file to the server.
 */
export async function uploadFile<Route extends string = string>(
	params: UploadFileParams<Route>,
): Promise<UploadResult> {
	const formData = new FormData();
	formData.append('route', params.route);
	formData.append('files', params.file);

	if (params.metadata) {
		formData.append('metadata', JSON.stringify(params.metadata));
	}

	return sendUpload(formData, params);
}

/**
 * Upload multiple files to the server.
 */
export async function uploadFiles<Route extends string = string>(
	params: UploadFilesParams<Route>,
): Promise<UploadResult> {
	const fileArray =
		params.files instanceof FileList ? Array.from(params.files) : params.files;

	const formData = new FormData();
	formData.append('route', params.route);

	for (const file of fileArray) {
		formData.append('files', file);
	}

	if (params.metadata) {
		formData.append('metadata', JSON.stringify(params.metadata));
	}

	return sendUpload(formData, params);
}

// ─── React Hooks ─────────────────────────────────────────────────────────────

interface UploadHookOptions<Route extends string = string> {
	/** Server endpoint URL. Default: '/api/upload' */
	api?: string;
	/** Custom request credentials */
	credentials?: RequestCredentials;
	/** Custom headers */
	headers?: HeadersInit;
	/** Optional metadata */
	metadata?: Record<string, unknown>;
	/** Called when upload encounters an error */
	onError?: (error: UploadError) => void;
	/** Called when upload completes successfully */
	onSuccess?: (result: UploadResult) => void;
	/** Upload route name */
	route: Route;
}

interface UploadHookState {
	error: UploadError | null;
	isError: boolean;
	isPending: boolean;
	isSuccess: boolean;
	metadata: Record<string, unknown>;
	progress: number;
	uploadedFiles: Array<FileInfo>;
}

interface UseUploadFileReturn<Route extends string = string> extends UploadHookState {
	control: UseUploadFileReturn<Route>;
	reset: () => void;
	upload: (file: File) => void;
	uploadAsync: (file: File) => Promise<UploadResult>;
}

interface UseUploadFilesReturn<Route extends string = string> extends UploadHookState {
	control: UseUploadFilesReturn<Route>;
	reset: () => void;
	upload: (files: Array<File> | FileList) => void;
	uploadAsync: (files: Array<File> | FileList) => Promise<UploadResult>;
}

const INITIAL_STATE: UploadHookState = {
	error: null,
	isError: false,
	isPending: false,
	isSuccess: false,
	metadata: {},
	progress: 0,
	uploadedFiles: [],
};

/**
 * React hook for uploading a single file.
 */
export function useUploadFile<Route extends string = string>(
	options: UploadHookOptions<Route>,
): UseUploadFileReturn<Route> {
	const [state, setState] = useState<UploadHookState>(INITIAL_STATE);
	const abortRef = useRef<AbortController | null>(null);

	const reset = useCallback(() => {
		abortRef.current?.abort();
		abortRef.current = null;
		setState(INITIAL_STATE);
	}, []);

	const uploadAsync = useCallback(
		async (file: File): Promise<UploadResult> => {
			abortRef.current?.abort();
			const controller = new AbortController();
			abortRef.current = controller;

			setState({
				...INITIAL_STATE,
				isPending: true,
			});

			try {
				const result = await uploadFile({
					api: options.api,
					credentials: options.credentials,
					file,
					headers: options.headers,
					metadata: options.metadata,
					onProgress: (progress) => {
						setState((prev) => ({ ...prev, progress }));
					},
					route: options.route,
					signal: controller.signal,
				});

				setState({
					error: null,
					isError: false,
					isPending: false,
					isSuccess: true,
					metadata: result.metadata,
					progress: 1,
					uploadedFiles: result.files,
				});

				options.onSuccess?.(result);
				return result;
			} catch (err) {
				const error =
					err instanceof UploadError
						? err
						: new UploadError('unknown', 'An unknown error occurred.');

				setState({
					error,
					isError: true,
					isPending: false,
					isSuccess: false,
					metadata: {},
					progress: 0,
					uploadedFiles: [],
				});

				options.onError?.(error);
				throw error;
			}
		},
		[
			options.api,
			options.credentials,
			options.headers,
			options.metadata,
			options.route,
			options.onSuccess,
			options.onError,
		],
	);

	const upload = useCallback(
		(file: File) => {
			uploadAsync(file).catch(() => {
				// Error state is already set in uploadAsync
			});
		},
		[uploadAsync],
	);

	const result: UseUploadFileReturn<Route> = {
		...state,
		control: null as unknown as UseUploadFileReturn<Route>,
		reset,
		upload,
		uploadAsync,
	};
	result.control = result;

	return result;
}

/**
 * React hook for uploading multiple files.
 */
export function useUploadFiles<Route extends string = string>(
	options: UploadHookOptions<Route>,
): UseUploadFilesReturn<Route> {
	const [state, setState] = useState<UploadHookState>(INITIAL_STATE);
	const abortRef = useRef<AbortController | null>(null);

	const reset = useCallback(() => {
		abortRef.current?.abort();
		abortRef.current = null;
		setState(INITIAL_STATE);
	}, []);

	const uploadAsync = useCallback(
		async (files: Array<File> | FileList): Promise<UploadResult> => {
			abortRef.current?.abort();
			const controller = new AbortController();
			abortRef.current = controller;

			setState({
				...INITIAL_STATE,
				isPending: true,
			});

			try {
				const result = await uploadFiles({
					api: options.api,
					credentials: options.credentials,
					files,
					headers: options.headers,
					metadata: options.metadata,
					onProgress: (progress) => {
						setState((prev) => ({ ...prev, progress }));
					},
					route: options.route,
					signal: controller.signal,
				});

				setState({
					error: null,
					isError: false,
					isPending: false,
					isSuccess: true,
					metadata: result.metadata,
					progress: 1,
					uploadedFiles: result.files,
				});

				options.onSuccess?.(result);
				return result;
			} catch (err) {
				const error =
					err instanceof UploadError
						? err
						: new UploadError('unknown', 'An unknown error occurred.');

				setState({
					error,
					isError: true,
					isPending: false,
					isSuccess: false,
					metadata: {},
					progress: 0,
					uploadedFiles: [],
				});

				options.onError?.(error);
				throw error;
			}
		},
		[
			options.api,
			options.credentials,
			options.headers,
			options.metadata,
			options.route,
			options.onSuccess,
			options.onError,
		],
	);

	const upload = useCallback(
		(files: Array<File> | FileList) => {
			uploadAsync(files).catch(() => {
				// Error state is already set in uploadAsync
			});
		},
		[uploadAsync],
	);

	const result: UseUploadFilesReturn<Route> = {
		...state,
		control: null as unknown as UseUploadFilesReturn<Route>,
		reset,
		upload,
		uploadAsync,
	};
	result.control = result;

	return result;
}

// ─── Typed Hook Factory ─────────────────────────────────────────────────────

/**
 * Create typed upload hooks where the `route` param is constrained
 * to the route names defined in your upload handler.
 *
 * @example
 * ```ts
 * import { createUploadHooks } from '@nurodev/better-r2-upload/client';
 * import type { upload } from '../server/upload-handler';
 *
 * const { useUploadFile, useUploadFiles } = createUploadHooks<typeof upload>();
 * ```
 */
export function createUploadHooks<T extends UploadHandler>(): {
	useUploadFile: (
		options: UploadHookOptions<InferRoutes<T>>,
	) => UseUploadFileReturn<InferRoutes<T>>;
	useUploadFiles: (
		options: UploadHookOptions<InferRoutes<T>>,
	) => UseUploadFilesReturn<InferRoutes<T>>;
} {
	return {
		useUploadFile: useUploadFile as (
			options: UploadHookOptions<InferRoutes<T>>,
		) => UseUploadFileReturn<InferRoutes<T>>,
		useUploadFiles: useUploadFiles as (
			options: UploadHookOptions<InferRoutes<T>>,
		) => UseUploadFilesReturn<InferRoutes<T>>,
	};
}

// ─── Re-exports ──────────────────────────────────────────────────────────────

export type {
	FileInfo,
	InferRoutes,
	UploadErrorType,
	UploadFileParams,
	UploadFilesParams,
	UploadHandler,
	UploadParams,
	UploadResult,
} from '~/types';

// ─── Internal Helpers ────────────────────────────────────────────────────────

function sendUpload(
	formData: FormData,
	params: {
		api?: string;
		credentials?: RequestCredentials;
		headers?: HeadersInit;
		onProgress?: (progress: number) => void;
		signal?: AbortSignal;
	},
): Promise<UploadResult> {
	const url = params.api ?? DEFAULT_API;

	// Use XHR when progress tracking is needed, fetch otherwise
	if (params.onProgress) {
		return sendWithXhr(url, formData, params);
	}

	return sendWithFetch(url, formData, params);
}

async function sendWithFetch(
	url: string,
	formData: FormData,
	params: {
		credentials?: RequestCredentials;
		headers?: HeadersInit;
		signal?: AbortSignal;
	},
): Promise<UploadResult> {
	let response: Response;
	try {
		response = await fetch(url, {
			body: formData,
			credentials: params.credentials,
			headers: params.headers,
			method: 'POST',
			signal: params.signal,
		});
	} catch (err) {
		if (err instanceof DOMException && err.name === 'AbortError') {
			throw new UploadError('aborted', 'Upload was cancelled.');
		}
		throw new UploadError('unknown', 'Network request failed.');
	}

	return parseResponse(response);
}

function sendWithXhr(
	url: string,
	formData: FormData,
	params: {
		credentials?: RequestCredentials;
		headers?: HeadersInit;
		onProgress?: (progress: number) => void;
		signal?: AbortSignal;
	},
): Promise<UploadResult> {
	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();

		xhr.open('POST', url);

		if (params.credentials) {
			xhr.withCredentials = params.credentials === 'include';
		}

		if (params.headers) {
			const entries =
				params.headers instanceof Headers
					? params.headers.entries()
					: Object.entries(params.headers as Record<string, string>);
			for (const [key, value] of entries) {
				xhr.setRequestHeader(key, value);
			}
		}

		xhr.upload.onprogress = (event) => {
			if (event.lengthComputable && params.onProgress) {
				params.onProgress(event.loaded / event.total);
			}
		};

		xhr.onload = async () => {
			try {
				const data = JSON.parse(xhr.responseText) as
					| UploadResult
					| { error: { message: string; type: UploadErrorType } };

				if (xhr.status >= 200 && xhr.status < 300) {
					resolve(data as UploadResult);
				} else if ('error' in data) {
					reject(new UploadError(data.error.type, data.error.message));
				} else {
					reject(new UploadError('unknown', 'Upload failed.'));
				}
			} catch {
				reject(new UploadError('unknown', 'Failed to parse response.'));
			}
		};

		xhr.onerror = () => {
			reject(new UploadError('unknown', 'Network request failed.'));
		};

		if (params.signal) {
			params.signal.addEventListener('abort', () => {
				xhr.abort();
				reject(new UploadError('aborted', 'Upload was cancelled.'));
			});
		}

		xhr.send(formData);
	});
}

async function parseResponse(response: Response): Promise<UploadResult> {
	let data: UploadResult | { error: { message: string; type: UploadErrorType } };

	try {
		data = (await response.json()) as typeof data;
	} catch {
		throw new UploadError('unknown', 'Failed to parse server response.');
	}

	if (!response.ok) {
		if ('error' in data) {
			throw new UploadError(data.error.type, data.error.message);
		}
		throw new UploadError('unknown', 'Upload failed.');
	}

	return data as UploadResult;
}
