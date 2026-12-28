import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';

import { Admission } from '#/lib/admission.ts';
import { encodeEnvelope } from '#/lib/cbor.ts';
import { GithubKeys } from '#/lib/github-keys.ts';
import { LIMITS } from '#/lib/limits.ts';
import type { Limits } from '#/lib/limits.ts';
import { createApp } from '#/router.ts';
import type { Services } from '#/router.ts';
import { bytesOf } from '#/tests/helpers/bytes.ts';
import { decodeCbor } from '#/tests/helpers/cbor.ts';
import type { CborValue } from '#/tests/helpers/cbor.ts';
import { KEY, SECONDARY_KEY } from '#/tests/helpers/entries.ts';
import { signToken } from '#/tests/helpers/github-token.ts';

export const ENDPOINT = 'https://vp-remote-cache.nuro.workers.dev/projects/workshop';

export interface Answer {
	body: Uint8Array;
	headers: Headers;
	status: number;
	text: string;
}

export interface AppOptions extends Partial<Omit<Services, 'limits'>> {
	env?: Partial<Cloudflare.Env>;
	limits?: Partial<Limits>;
}

type Send = (request: Request) => Promise<Answer>;

/**
 * Starts the app as a new isolate would. The function that it returns sends one request,
 * reads the whole answer, and waits for the work that goes on after it.
 */
export function startApp({
	admission = new Admission(),
	env: overrides,
	keys = new GithubKeys(),
	limits,
}: AppOptions = {}): Send {
	const app = createApp({
		admission,
		keys,
		limits: {
			...LIMITS,
			...limits,
		},
	});

	return async (request) => {
		const ctx = createExecutionContext();
		const response = await app(
			request,
			{
				...env,
				...overrides,
			},
			ctx,
		);
		const body = await response.bytes();
		await waitOnExecutionContext(ctx);
		return {
			body,
			headers: response.headers,
			status: response.status,
			text: new TextDecoder().decode(body),
		};
	};
}

/**
 * Builds a request with the cache token.
 */
export function buildRequest(url: string, init: RequestInit = {}): Request {
	const headers = new Headers(init.headers);
	if (!headers.has('X-Remote-Cache-Token')) {
		headers.set('X-Remote-Cache-Token', env.CACHE_TOKEN);
	}
	return new Request(url, {
		...init,
		headers,
	});
}

/**
 * Builds the request that reads an entry.
 */
export function buildFetch(
	key: Uint8Array = KEY,
	secondaryKey: Uint8Array = SECONDARY_KEY,
	init: RequestInit = {},
): Request {
	return buildRequest(`${ENDPOINT}/fetch`, {
		body: encodeEnvelope([
			['key', key],
			['secondary_key', secondaryKey],
		]),
		headers: {
			'Content-Type': 'application/cbor',
		},
		method: 'POST',
		...init,
	});
}

export interface StoreOptions {
	blob?: Uint8Array;
	isBlobFirst?: boolean;
	key?: Uint8Array;
	secondaryKey?: Uint8Array;
	token?: string;
	value?: Uint8Array;
}

/**
 * Builds the request that stores an entry, the way a browser builds a form.
 */
export async function buildStore({
	blob,
	isBlobFirst = false,
	key = KEY,
	secondaryKey = SECONDARY_KEY,
	token,
	value = bytesOf('value'),
}: StoreOptions = {}): Promise<Request> {
	const metadata = encodeEnvelope([
		['key', key],
		['secondary_key', secondaryKey],
		['value', value],
	]);
	const parts: Array<[name: string, part: Blob]> = [
		[
			'metadata',
			new Blob([metadata], {
				type: 'application/cbor',
			}),
		],
	];
	if (blob) {
		parts.push([
			'blob',
			new Blob([blob], {
				type: 'application/octet-stream',
			}),
		]);
	}

	const form = new FormData();
	for (const [name, part] of isBlobFirst ? parts.toReversed() : parts) {
		form.append(name, part, name);
	}

	const encoded = new Response(form);
	const body = await encoded.bytes();
	return buildRequest(`${ENDPOINT}/store`, {
		body,
		headers: {
			Authorization: `Bearer ${token ?? (await signToken())}`,
			'Content-Length': String(body.length),
			'Content-Type': encoded.headers.get('Content-Type') ?? '',
		},
		method: 'POST',
	});
}

/**
 * Decodes the CBOR of an answer, and fails when the answer is an error.
 */
export function decodeAnswer({ body, status, text }: Answer): CborValue {
	if (status !== 200) throw new Error(`Answered ${status} ${text}`);

	return decodeCbor(body);
}

/**
 * Reads the blob ID from the answer to a store.
 */
export function getBlobId(answer: Answer): string {
	const decoded = decodeAnswer(answer);
	const blobId =
		decoded !== null && typeof decoded === 'object' && 'blob_id' in decoded
			? decoded.blob_id
			: null;
	if (typeof blobId !== 'string') throw new Error('Expected a blob ID');

	return blobId;
}
