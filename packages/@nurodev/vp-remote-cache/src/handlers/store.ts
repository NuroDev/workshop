import { Result } from 'better-result';
import type * as z from 'zod';

import type { HandlerContext, Reply } from '#/handlers/types.ts';
import { BlobUpload } from '#/lib/blob-upload.ts';
import { cborResponse, decodeEnvelope } from '#/lib/cbor.ts';
import { abandon, publish, reserve } from '#/lib/database.ts';
import type { Reservation } from '#/lib/database.ts';
import { attempt, fail } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';
import { boundaryFrom, multipart } from '#/lib/multipart.ts';
import { collect, contentLength, Input } from '#/lib/streams.ts';
import type { WriteIdentity } from '#/lib/write-policy.ts';
import { logger } from '#/logger.ts';
import { StoreMetadataSchema } from '#/schemas/envelope.schema.ts';

interface Upload {
	boundary: string;
	length: number | null;
	reservation: Reservation;
}

/**
 * Stores an entry, and publishes it once all of it is in R2. Call it only for a request
 * that `authorizeWrite` accepted.
 */
export async function storeEntry(
	context: HandlerContext,
	identity: WriteIdentity,
): Promise<Result<Reply, CacheError>> {
	return Result.gen(async function* () {
		const { ctx, deadline, env, limits, request, scope } = context;
		const boundary = yield* boundaryFrom(request.headers.get('Content-Type'));
		const length = yield* contentLength(request, limits.store);
		const reservation = yield* Result.await(
			deadline.run(
				reserve(env.INDEX, {
					bytes: length ?? limits.store,
					scope,
					tokenExp: identity.exp,
				}),
			),
		);

		const stored = await writeEntry(context, {
			boundary,
			length,
			reservation,
		});
		const blobId = yield* stored.tapError(() => {
			ctx.waitUntil(giveUp(env.INDEX, reservation));
		});
		return Result.ok({
			outcome: 'stored' as const,
			response: cborResponse([['blob_id', blobId]]),
		});
	});
}

async function writeEntry(
	{ deadline, env, limits, request }: HandlerContext,
	{ boundary, length, reservation }: Upload,
): Promise<Result<string | null, CacheError>> {
	return Result.gen(async function* () {
		using input = yield* Input.open(request.body, length ?? limits.store, deadline);
		let blobId: string | null = null;
		let blobSize = 0;
		let metadata: z.infer<typeof StoreMetadataSchema> | null = null;
		for await (const next of multipart(input, boundary, limits.headers)) {
			const part = yield* next;
			if (part.name === 'blob') {
				const upload = new BlobUpload({
					deadline,
					env,
					limit: limits.blob,
					reservation,
				});
				for await (const chunk of part.body) {
					yield* Result.await(upload.write(yield* chunk));
				}
				blobSize = yield* Result.await(upload.finish());
				blobId = crypto.randomUUID();
				continue;
			}

			const bytes = yield* Result.await(collect(part.body, limits.metadata));
			const { key, secondary_key, value } = yield* decodeEnvelope(
				bytes,
				StoreMetadataSchema,
				limits,
			);
			metadata = {
				key,
				secondary_key,
				value,
			};
			yield* Result.await(
				deadline.run(
					attempt(async () =>
						env.ARTIFACTS.put(reservation.valueObject, value),
					),
				),
			);
		}
		if (metadata === null || (length !== null && input.receivedBytes !== length)) {
			return fail('invalid_request');
		}

		yield* Result.await(
			deadline.run(
				publish(env.INDEX, {
					blobId,
					blobSize,
					key: metadata.key,
					reservationId: reservation.id,
					secondaryKey: metadata.secondary_key,
					valueSize: metadata.value.length,
				}),
			),
		);
		return Result.ok(blobId);
	});
}

async function giveUp(db: D1Database, { id }: Reservation): Promise<void> {
	const abandoned = await abandon(db, id);
	abandoned.tapError((error) => {
		logger.store.warn('Could not abandon generation {generation}', {
			error,
			generation: id,
		});
	});
}
