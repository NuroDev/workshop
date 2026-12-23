import { safeFetch } from '@nurodev/workers-utils/fetch';
import type { HttpError, NetworkError, TimeoutError } from '@nurodev/workers-utils/fetch';
import { safeJsonParse } from '@nurodev/workers-utils/json';
import { Result, TaggedError } from 'better-result';

import { SpkDigestSchema } from '#/schemas/spk-digest.schema.ts';
import type { SpkDigest } from '#/schemas/spk-digest.schema.ts';

const CACHE_MAX_AGE_SECONDS = 31_536_000;
export const DOWNLOAD_TIMEOUT_MS = 60_000;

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
 * Gets the digest of a `.spk`, from the cache when it is there. `link` must name content
 * that never changes, because the digest is cached under it for a year.
 */
export async function getSpkDigest<E>(options: {
	link: string;
	openSpk: () => Promise<Result<ReadableStream<Uint8Array> | null, E>>;
	origin: string;
	packageId: string;
}): Promise<Result<SpkDigest, E | SpkReadError>> {
	const { link, openSpk, origin, packageId } = options;
	const cacheKey = `${origin}/digest/${packageId}/${encodeURIComponent(link)}`;

	const cached = await readCache(cacheKey);
	if (cached) return Result.ok(cached);

	const body = await openSpk();
	if (body.isErr()) return Result.err(body.error);
	if (!body.value)
		return Result.err(
			new SpkReadError({
				cause: 'empty response',
				url: link,
			}),
		);

	const digest = await hashSpk(body.value, link);
	if (digest.isErr()) return Result.err(digest.error);

	await writeCache(cacheKey, digest.value);

	return Result.ok(digest.value);
}

/**
 * Opens the body of an upstream `.spk`.
 */
export async function fetchSpk(
	url: string,
): Promise<
	Result<ReadableStream<Uint8Array> | null, HttpError | NetworkError | TimeoutError>
> {
	const response = await safeFetch(url, {
		timeout: DOWNLOAD_TIMEOUT_MS,
	});
	if (response.isErr()) return Result.err(response.error);

	return Result.ok(response.value.body);
}

async function hashSpk(
	body: ReadableStream<Uint8Array>,
	url: string,
): Promise<Result<SpkDigest, SpkReadError>> {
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
