import { HttpError, NetworkError, safeFetch, TimeoutError } from '@result/fetch';
import { Result } from 'better-result';

import { TooLargeError, WrongTypeError } from './errors';

const DEFAULT_TIMEOUT_MS = 10_000;
const HTML_BYTE_CAP = 5 * 1024 * 1024; // 5 MB
const ASSET_BYTE_CAP = 2 * 1024 * 1024; // 2 MB

/**
 * Discriminated union of failures any brandbear fetcher can return. Compose
 * `safeFetch`'s tagged errors with our two HTTP-aware additions
 * ({@link WrongTypeError}, {@link TooLargeError}).
 *
 * Callers should `matchError` over this union to handle each case
 * exhaustively.
 */
export type FetchError =
	| HttpError
	| NetworkError
	| TimeoutError
	| TooLargeError
	| WrongTypeError;

export interface FetchHtmlResult {
	body: string;
	finalUrl: string;
	status: number;
}

export interface FetchBytesResult {
	bytes: Uint8Array;
	contentType: string;
	finalUrl: string;
}

/**
 * Build the `User-Agent` string used by every outbound request.
 *
 * The contact email is surfaced in the UA so site owners can reach us if our
 * crawler misbehaves — see plans/architecture.md "Politeness & abuse
 * prevention".
 *
 * @param contactEmail - Email injected via `env.BOT_CONTACT_EMAIL`.
 */
export function userAgent(contactEmail: string): string {
	return `BrandbearBot/1.0 (+mailto:${contactEmail})`;
}

/**
 * Fetch the HTML at `url` with our identifying UA and a hard byte cap.
 *
 * Delegates the request to `@result/fetch`'s `safeFetch`, which surfaces
 * network / status / timeout failures as tagged `Result.err`s. On top of that
 * we enforce two brandbear-specific rules:
 *
 * 1. **Content-Type gating** — the response must declare `html` or `xml`.
 *    Anything else (PDF, plain text, octet-stream) returns
 *    {@link WrongTypeError}.
 * 2. **Byte cap** — the body is streamed into memory chunk-by-chunk so we can
 *    abort if it would exceed {@link HTML_BYTE_CAP}, returning
 *    {@link TooLargeError}.
 *
 * Never throws.
 *
 * @param url - Absolute URL to fetch.
 * @param options.contactEmail - Surfaced in the `User-Agent`.
 * @param options.timeoutMs - Per-request timeout; defaults to 10s.
 *
 * @returns `Ok` with body + final URL + status, or `Err` describing the failure mode.
 */
export async function fetchHtml(
	url: string,
	options: { contactEmail: string; timeoutMs?: number } = {
		contactEmail: 'noreply@example.com',
	},
): Promise<Result<FetchHtmlResult, FetchError>> {
	const response = await safeFetch(url, {
		headers: {
			accept: 'text/html,application/xhtml+xml',
			'accept-language': 'en-US,en;q=0.9',
			'user-agent': userAgent(options.contactEmail),
		},
		redirect: 'follow',
		timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
	});
	if (response.isErr()) return Result.err(response.error);

	const res = response.value;
	const contentType = res.headers.get('content-type') ?? '';
	if (!contentType.includes('html') && !contentType.includes('xml'))
		return Result.err(
			new WrongTypeError({
				contentType,
				expected: 'html',
				url,
			}),
		);

	const body = await readCapped(res, HTML_BYTE_CAP, url);
	if (body.isErr()) return Result.err(body.error);

	return Result.ok({
		body: new TextDecoder('utf-8').decode(body.value),
		finalUrl: res.url || url,
		status: res.status,
	});
}

/**
 * Fetch a JSON document (e.g. a web app manifest) with our identifying UA and
 * a hard byte cap.
 *
 * Mirrors {@link fetchHtml} but content-type-gates to `application/json` /
 * `application/manifest+json` / `application/ld+json`. The spec serves web
 * app manifests as `application/manifest+json`, which `fetchHtml`'s `html`/`xml`
 * gate rejects — so the manifest pipeline needs its own entrypoint.
 *
 * @param url - Absolute URL to fetch.
 * @param options.contactEmail - Surfaced in the `User-Agent`.
 * @param options.timeoutMs - Per-request timeout; defaults to 10s.
 *
 * @returns `Ok` with body + final URL + status, or `Err` describing the failure mode.
 */
export async function fetchJson(
	url: string,
	options: { contactEmail: string; timeoutMs?: number } = {
		contactEmail: 'noreply@example.com',
	},
): Promise<Result<FetchHtmlResult, FetchError>> {
	const response = await safeFetch(url, {
		headers: {
			accept: 'application/manifest+json,application/json;q=0.9,*/*;q=0.1',
			'accept-language': 'en-US,en;q=0.9',
			'user-agent': userAgent(options.contactEmail),
		},
		redirect: 'follow',
		timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
	});
	if (response.isErr()) return Result.err(response.error);

	const res = response.value;
	const contentType = res.headers.get('content-type') ?? '';
	if (!contentType.includes('json'))
		return Result.err(
			new WrongTypeError({
				contentType,
				expected: 'json',
				url,
			}),
		);

	const body = await readCapped(res, HTML_BYTE_CAP, url);
	if (body.isErr()) return Result.err(body.error);

	return Result.ok({
		body: new TextDecoder('utf-8').decode(body.value),
		finalUrl: res.url || url,
		status: res.status,
	});
}

/**
 * Fetch an asset (logo / icon / favicon) into memory.
 *
 * Delegates the network request to `safeFetch` and enforces the 2 MB byte
 * cap — first via `Content-Length` when present, then via a streaming check
 * — so a malicious response can't blow the worker's memory budget.
 *
 * @param url - Absolute URL to fetch.
 * @param options.contactEmail - Surfaced in the `User-Agent`.
 * @param options.timeoutMs - Per-request timeout; defaults to 10s.
 *
 * @returns `Ok` with the bytes, content-type, and final URL, or `Err` describing the failure mode.
 */
export async function fetchAssetBytes(
	url: string,
	options: { contactEmail: string; timeoutMs?: number } = {
		contactEmail: 'noreply@example.com',
	},
): Promise<Result<FetchBytesResult, FetchError>> {
	const response = await safeFetch(url, {
		headers: {
			accept: 'image/svg+xml,image/png,image/jpeg,image/webp,image/x-icon,*/*;q=0.5',
			'user-agent': userAgent(options.contactEmail),
		},
		redirect: 'follow',
		timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
	});
	if (response.isErr()) return Result.err(response.error);

	const res = response.value;
	const declared = Number(res.headers.get('content-length') ?? '0');
	if (declared && declared > ASSET_BYTE_CAP)
		return Result.err(
			new TooLargeError({
				capBytes: ASSET_BYTE_CAP,
				observedBytes: declared,
				url,
			}),
		);

	const body = await readCapped(res, ASSET_BYTE_CAP, url);
	if (body.isErr()) return Result.err(body.error);

	return Result.ok({
		bytes: body.value,
		contentType: res.headers.get('content-type') ?? 'application/octet-stream',
		finalUrl: res.url || url,
	});
}

/**
 * Stream a {@link Response} body into a single `Uint8Array`, aborting early
 * if the total would exceed `cap` bytes.
 *
 * @param response - The response to drain. Body is consumed by this call.
 * @param cap - Hard byte cap.
 * @param url - The request URL, used only for the error message.
 */
async function readCapped(
	response: Response,
	cap: number,
	url: string,
): Promise<Result<Uint8Array, TooLargeError>> {
	const reader = response.body?.getReader();
	if (!reader) return Result.ok(new Uint8Array());

	const chunks = new Array<Uint8Array>();
	let total = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > cap) {
			await reader.cancel();
			return Result.err(
				new TooLargeError({
					capBytes: cap,
					observedBytes: total,
					url,
				}),
			);
		}
		chunks.push(value);
	}

	const buffer = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		buffer.set(chunk, offset);
		offset += chunk.byteLength;
	}

	return Result.ok(buffer);
}
