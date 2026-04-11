import { useCallback, useRef, useState } from 'react';
import { UploadError, uploadFile, uploadFiles } from '~/client';
import type { FileInfo, InferRoutes, UploadHandler, UploadResult } from '~/types';

// ─── Types ───────────────────────────────────────────────────────────────────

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

// ─── Constants ───────────────────────────────────────────────────────────────

const INITIAL_STATE: UploadHookState = {
	error: null,
	isError: false,
	isPending: false,
	isSuccess: false,
	metadata: {},
	progress: 0,
	uploadedFiles: [],
};

// ─── Hooks ───────────────────────────────────────────────────────────────────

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
		[options],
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
		[options],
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
 * import { createUploadHooks } from '@better-upload/workers/react';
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
