import { Result } from 'better-result';

import type { HandlerContext, Reply } from '#/handlers/types.ts';
import { cborResponse, decodeEnvelope } from '#/lib/cbor.ts';
import { selectEntries } from '#/lib/database.ts';
import { cancelValues, streamEntries } from '#/lib/entry-stream.ts';
import type { OpenEntry } from '#/lib/entry-stream.ts';
import { attempt, fail, toUnavailable } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';
import { parameters } from '#/lib/multipart.ts';
import { contentLength, readBody } from '#/lib/streams.ts';
import type { StoredEntry } from '#/schemas/database.schema.ts';
import { FetchRequestSchema } from '#/schemas/envelope.schema.ts';

/**
 * Answers with the entries of a key, newest first, or with the key of a similar entry.
 */
export async function fetchEntries({
	ctx,
	deadline,
	env,
	limits,
	request,
	scope,
}: HandlerContext): Promise<Result<Reply, CacheError>> {
	return Result.gen(async function* () {
		const { type } = yield* parameters(request.headers.get('Content-Type') ?? '');
		if (type !== 'application/cbor') return fail('invalid_request');

		yield* contentLength(request, limits.fetch);
		const body = yield* Result.await(readBody(request.body, limits.fetch, deadline));
		const { key, secondary_key: secondaryKey } = yield* decodeEnvelope(
			body,
			FetchRequestSchema,
			limits,
		);
		const selection = yield* Result.await(
			deadline.run(
				selectEntries(env.INDEX, scope.scope_id, {
					key,
					secondaryKey,
				}),
			),
		);

		if (selection.kind === 'fallback') {
			return Result.ok({
				outcome: selection.kind,
				response: cborResponse([
					['kind', 'fallback'],
					['key', selection.key],
				]),
			});
		}

		const opened = await deadline.run(
			openEntries(env.ARTIFACTS, selection.entries, limits.value),
		);
		const entries = yield* opened.mapError(toUnavailable);
		return Result.ok({
			outcome: selection.kind,
			response: streamEntries(entries, ctx),
		});
	});
}

async function openEntries(
	bucket: R2Bucket,
	entries: ReadonlyArray<StoredEntry>,
	limit: number,
): Promise<Result<Array<OpenEntry>, CacheError>> {
	const results = await Promise.all(
		entries.map(async (entry) => openEntry(bucket, entry, limit)),
	);
	const [opened, [error]] = Result.partition(results);
	if (!error) return Result.ok(opened);

	await cancelValues(opened);
	return Result.err(error);
}

async function openEntry(
	bucket: R2Bucket,
	entry: StoredEntry,
	limit: number,
): Promise<Result<OpenEntry, CacheError>> {
	const found = await attempt(async () => bucket.get(entry.value_object));
	if (found.isErr()) return Result.err(found.error);
	if (found.value === null) return fail('unavailable');

	const { body, size } = found.value;
	const opened: OpenEntry = {
		blobId: entry.blob_id,
		size,
		// oxlint-disable-next-line typescript/no-unsafe-assignment -- Cloudflare types the stream of an R2 object as `any`, but it yields bytes.
		value: body.getReader(),
	};
	if (size === entry.value_size && size <= limit) return Result.ok(opened);

	await cancelValues([opened]);
	return fail('unavailable');
}
