import { safeFetch } from '@nurodev/workers-utils/fetch';
import type { HttpError, NetworkError, TimeoutError } from '@nurodev/workers-utils/fetch';
import { safeJsonParse } from '@nurodev/workers-utils/json';
import { Result, TaggedError } from 'better-result';

import { SpkDigestSchema } from '#/schemas/spk-digest.ts';
import type { SpkDigest } from '#/schemas/spk-digest.ts';

const CACHE_MAX_AGE_SECONDS = 31_536_000;
const DOWNLOAD_TIMEOUT_MS = 60_000;

/**
 * The upstream answered, but its `.spk` could not be read to the end.
 */
export class SpkReadError extends TaggedError('SpkReadError')<{
	cause: unknown;
	message: string;
	url: string;
}> {
	constructor(args: { cause: unknown; url: string }) {
		super({
			cause: args.cause,
			message: `Failed to read ${args.url}: ${String(args.cause)}`,
			url: args.url,
		});
	}
}

/**
 * Every error {@link getSpkDigest} can return.
 */
export type SpkDigestError = HttpError | NetworkError | SpkReadError | TimeoutError;

class DigestCacheError extends TaggedError('DigestCacheError')<{
	cause: unknown;
	message: string;
}> {
	constructor(args: { cause: unknown; operation: 'read' | 'write' }) {
		super({
			cause: args.cause,
			message: `Failed to ${args.operation} a digest: ${String(args.cause)}`,
		});
	}
}

/**
 * Gets the digest of an upstream `.spk`. The first call streams the file through a hash,
 * and later calls read the digest from the cache.
 *
 * @param options The package, its `.spk` URL, and the origin to cache the digest under
 * @returns `Ok` with the digest, or `Err` when the `.spk` cannot be downloaded
 */
export async function getSpkDigest(options: {
	origin: string;
	packageId: string;
	url: string;
}): Promise<Result<SpkDigest, SpkDigestError>> {
	const { origin, packageId, url } = options;
	const cacheKey = `${origin}/digest/${packageId}/${encodeURIComponent(url)}`;

	const cached = await readCache(cacheKey);
	if (cached) return Result.ok(cached);

	const digest = await hashSpk(url);
	if (digest.isErr()) return Result.err(digest.error);

	await writeCache(cacheKey, digest.value);

	return Result.ok(digest.value);
}

async function hashSpk(url: string): Promise<Result<SpkDigest, SpkDigestError>> {
	const response = await safeFetch(url, {
		timeout: DOWNLOAD_TIMEOUT_MS,
	});
	if (response.isErr()) return Result.err(response.error);

	const { body } = response.value;
	if (!body)
		return Result.err(
			new SpkReadError({
				cause: 'empty response',
				url,
			}),
		);

	return Result.tryPromise({
		catch: (cause) =>
			new SpkReadError({
				cause,
				url,
			}),
		try: async () => {
			const stream = new crypto.DigestStream('MD5');
			// A failed download rejects both promises, so both are awaited together.
			const [md5] = await Promise.all([stream.digest, body.pipeTo(stream)]);

			return {
				md5: new Uint8Array(md5).toHex(),
				size: Number(stream.bytesWritten),
			};
		},
	});
}

async function readCache(key: string): Promise<SpkDigest | null> {
	const cached = await Result.tryPromise({
		catch: (cause) =>
			new DigestCacheError({
				cause,
				operation: 'read',
			}),
		try: async () => {
			const response = await caches.default.match(key);
			return response ? await response.text() : null;
		},
	});
	if (cached.isErr()) {
		warnCacheFailure(cached.error, key);
		return null;
	}
	if (cached.value === null) return null;

	return safeJsonParse(cached.value, SpkDigestSchema).unwrapOr(null);
}

async function writeCache(key: string, digest: SpkDigest): Promise<void> {
	const written = await Result.tryPromise({
		catch: (cause) =>
			new DigestCacheError({
				cause,
				operation: 'write',
			}),
		try: async () =>
			caches.default.put(
				key,
				Response.json(digest, {
					headers: {
						'Cache-Control': `public, max-age=${CACHE_MAX_AGE_SECONDS}`,
					},
				}),
			),
	});
	if (written.isErr()) {
		warnCacheFailure(written.error, key);
	}
}

function warnCacheFailure(error: DigestCacheError, key: string): void {
	// oxlint-disable-next-line no-console -- The request succeeds without the cache, so the log is the only trace.
	console.warn('[syno-registry] Digest cache failed', {
		error: error.message,
		key,
	});
}
