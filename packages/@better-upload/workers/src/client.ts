import type {
	UploadErrorType,
	UploadFileParams,
	UploadFilesParams,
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

// ─── Core Upload Functions ───────────────────────────────────────────────────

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
