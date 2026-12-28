import { Result } from 'better-result';

import { queryRows, toBlobColumn } from '#/lib/database.ts';
import { attempt } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';
import { logger } from '#/logger.ts';
import {
	AssociationRowsSchema,
	ExpiredGenerationRowsSchema,
} from '#/schemas/database.schema.ts';
import type { ExpiredGeneration } from '#/schemas/database.schema.ts';

const BATCH_SIZE = 16;

type Storage = Pick<Cloudflare.Env, 'ARTIFACTS' | 'INDEX'>;

/**
 * Deletes what no client can read any more: expired, retired, and abandoned generations
 * with their objects, then associations that point to a key without entries.
 */
export async function cleanup(env: Storage): Promise<Result<void, CacheError>> {
	return Result.gen(async function* () {
		const claim = crypto.randomUUID();
		const statement = env.INDEX.prepare(
			`UPDATE generations SET state = 'deleting', gc_claim = ?, gc_after = unixepoch() + 600
			WHERE generation_id IN (SELECT generation_id FROM generations WHERE gc_after <= unixepoch() ORDER BY gc_after LIMIT ?)
			RETURNING generation_id, value_object, blob_object, upload_id`,
		).bind(claim, BATCH_SIZE);
		const claimed = yield* Result.await(
			queryRows(statement, ExpiredGenerationRowsSchema),
		);

		const outcomes = await Promise.all(
			claimed.map(async (generation) => deleteGeneration(env, generation, claim)),
		);
		const [deleted] = Result.partition(outcomes);

		yield* Result.await(cleanAssociations(env.INDEX));
		logger.cleanup.info('Cleaned up', {
			claimed: claimed.length,
			deleted: deleted.length,
		});
		return Result.ok();
	});
}

async function deleteGeneration(
	env: Storage,
	generation: ExpiredGeneration,
	claim: string,
): Promise<Result<void, CacheError>> {
	const {
		blob_object: blobObject,
		generation_id: id,
		value_object: valueObject,
	} = generation;
	const deleted = await Result.gen(async function* () {
		yield* Result.await(abortUpload(env.ARTIFACTS, generation));
		yield* Result.await(
			attempt(async () => env.ARTIFACTS.delete([valueObject, blobObject])),
		);

		const statement = env.INDEX.prepare(
			`DELETE FROM generations WHERE generation_id = ? AND state = 'deleting' AND gc_claim = ?`,
		).bind(id, claim);
		yield* Result.await(attempt(async () => statement.run()));
		return Result.ok();
	});

	return deleted.tapError((error) => {
		logger.cleanup.warn('Could not delete generation {generation}', {
			error,
			generation: id,
		});
	});
}

/**
 * R2 does not check that a resumed upload still exists, so the upload may already be
 * complete, aborted, or gone.
 */
async function abortUpload(
	bucket: R2Bucket,
	{ blob_object: blobObject, upload_id: uploadId }: ExpiredGeneration,
): Promise<Result<void, CacheError>> {
	if (uploadId === null) return Result.ok();

	const aborted = await attempt(async () =>
		bucket.resumeMultipartUpload(blobObject, uploadId).abort(),
	);
	return aborted.isErr() && isUploadGone(aborted.error.cause) ? Result.ok() : aborted;
}

/**
 * The message of an R2 error ends with its code. `10024` means that the multipart upload
 * no longer exists.
 */
function isUploadGone(error: unknown): boolean {
	return error instanceof Error && error.message.endsWith('(10024)');
}

async function cleanAssociations(db: D1Database): Promise<Result<void, CacheError>> {
	return Result.gen(async function* () {
		const next = db
			.prepare(
				`SELECT scope_id, secondary_key FROM associations
				WHERE (scope_id, secondary_key) > (SELECT scope_id, secondary_key FROM maintenance WHERE id = 1)
				ORDER BY scope_id, secondary_key LIMIT ?`,
			)
			.bind(BATCH_SIZE);
		const associations = yield* Result.await(queryRows(next, AssociationRowsSchema));

		const last = associations.at(-1);
		const statements = [
			db
				.prepare(
					`DELETE FROM associations WHERE (scope_id, secondary_key) IN (
						SELECT scope_id, secondary_key FROM associations
						WHERE (scope_id, secondary_key) > (SELECT scope_id, secondary_key FROM maintenance WHERE id = 1)
						ORDER BY scope_id, secondary_key LIMIT ?)
						AND NOT EXISTS (SELECT 1 FROM entries e WHERE e.scope_id = associations.scope_id AND e.key = associations.target_key)`,
				)
				.bind(BATCH_SIZE),
			db
				.prepare(
					`UPDATE maintenance SET scope_id = ?, secondary_key = ? WHERE id = 1`,
				)
				.bind(
					last?.scope_id ?? '',
					toBlobColumn(last?.secondary_key ?? new Uint8Array()),
				),
		];
		yield* Result.await(attempt(async () => db.batch(statements)));
		return Result.ok();
	});
}
