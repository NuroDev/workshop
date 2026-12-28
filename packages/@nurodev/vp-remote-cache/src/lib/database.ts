import { Result } from 'better-result';
import type * as z from 'zod';

import { attempt, CacheError, fail } from '#/lib/errors.ts';
import { GRACE_SECONDS, LEASE_SECONDS } from '#/lib/limits.ts';
import {
	ScopeRowsSchema,
	SelectionRowsSchema,
	StoredEntryRowsSchema,
} from '#/schemas/database.schema.ts';
import type { Scope, StoredEntry } from '#/schemas/database.schema.ts';

export interface EntryKeys {
	key: Uint8Array;
	secondaryKey: Uint8Array;
}

export type Selection =
	| { entries: Array<StoredEntry>; kind: 'exact' }
	| { key: Uint8Array; kind: 'fallback' };

export interface Reservation {
	blobObject: string;
	id: string;
	valueObject: string;
}

export interface Publication extends EntryKeys {
	blobId: string | null;
	blobSize: number;
	reservationId: string;
	valueSize: number;
}

/**
 * Copies bytes into a value that D1 stores as a `BLOB`, so that an empty key or a key
 * that is not text stays as it is.
 */
export function toBlobColumn(bytes: Uint8Array): ArrayBuffer {
	return new Uint8Array(bytes).buffer;
}

/**
 * Runs a query, and checks its rows. Every failure is `unavailable`.
 */
export async function queryRows<Row>(
	statement: D1PreparedStatement,
	schema: z.ZodType<Array<Row>>,
): Promise<Result<Array<Row>, CacheError>> {
	const queried = await attempt(async () => statement.all(), 'unavailable');
	return queried.andThen(({ results }) => {
		const rows = schema.safeParse(results);
		return rows.success
			? Result.ok(rows.data)
			: Result.err(
					new CacheError({
						cause: rows.error,
						code: 'unavailable',
					}),
				);
	});
}

/**
 * Finds a registered namespace. It fails with `unknown_scope` when there is none, or when
 * it is turned off.
 */
export async function getScope(
	db: D1Database,
	id: string,
): Promise<Result<Scope, CacheError>> {
	const statement = db
		.prepare(
			`SELECT s.*, (s.writes_enabled AND d.writes_enabled) AS writes_enabled
			FROM scopes s, deployment d WHERE s.scope_id = ? AND s.enabled = 1 AND d.enabled = 1`,
		)
		.bind(id);

	const rows = await queryRows(statement, ScopeRowsSchema);
	return rows.andThen(([scope]) => (scope ? Result.ok(scope) : fail('unknown_scope')));
}

/**
 * Finds the entries of a key, or else the key that last used the same secondary key. It
 * fails with `miss` when there is neither.
 */
export async function selectEntries(
	db: D1Database,
	scopeId: string,
	{ key, secondaryKey }: EntryKeys,
): Promise<Result<Selection, CacheError>> {
	const statement = db
		.prepare(
			`SELECT * FROM (
				SELECT g.*, e.key, 'exact' AS kind, 0 AS priority, e.seq
				FROM entries e JOIN generations g ON g.generation_id = e.generation_id
				JOIN scopes s ON s.scope_id = e.scope_id CROSS JOIN deployment d
				WHERE e.scope_id = ?1 AND e.key = ?2 AND g.state = 'ready' AND g.expires_at > unixepoch()
					AND s.enabled = 1 AND d.enabled = 1
				ORDER BY e.seq DESC
				LIMIT (SELECT entries_per_key FROM scopes WHERE scope_id = ?1))
			UNION ALL
			SELECT * FROM (
				SELECT g.*, e.key, 'fallback' AS kind, 1 AS priority, e.seq
				FROM associations a JOIN entries e ON e.scope_id = a.scope_id AND e.key = a.target_key
				JOIN generations g ON g.generation_id = e.generation_id
				JOIN scopes s ON s.scope_id = e.scope_id CROSS JOIN deployment d
				WHERE a.scope_id = ?1 AND a.secondary_key = ?3 AND g.state = 'ready' AND g.expires_at > unixepoch()
					AND s.enabled = 1 AND d.enabled = 1
				LIMIT 1)
			ORDER BY priority, seq DESC`,
		)
		.bind(scopeId, toBlobColumn(key), toBlobColumn(secondaryKey));

	const queried = await queryRows(statement, SelectionRowsSchema);
	return queried.andThen((rows) => {
		const entries = rows.filter((row) => row.kind === 'exact');
		if (entries.length > 0) {
			return Result.ok({
				entries,
				kind: 'exact' as const,
			});
		}

		const fallback = rows.find((row) => row.kind === 'fallback');
		return fallback ? Result.ok(fallback) : fail('miss');
	});
}

/**
 * Finds the entry of a blob. A retired entry still has its blob during the grace period,
 * because a client may have read the entry just before.
 */
export async function selectBlob(
	db: D1Database,
	scopeId: string,
	blobId: string,
): Promise<Result<StoredEntry, CacheError>> {
	const statement = db
		.prepare(
			`SELECT g.* FROM generations g JOIN scopes s ON s.scope_id = g.scope_id CROSS JOIN deployment d
			WHERE g.scope_id = ? AND g.blob_id = ? AND s.enabled = 1 AND d.enabled = 1
				AND ((g.state = 'ready' AND g.expires_at > unixepoch()) OR (g.state = 'retired' AND g.gc_after > unixepoch()))`,
		)
		.bind(scopeId, blobId);

	const rows = await queryRows(statement, StoredEntryRowsSchema);
	return rows.andThen(([entry]) => (entry ? Result.ok(entry) : fail('blob_missing')));
}

/**
 * Reserves room for a store before it writes anything to R2. The database refuses it with
 * `unavailable` when the namespace is full, or when its policy has changed.
 */
export async function reserve(
	db: D1Database,
	{ bytes, scope, tokenExp }: { bytes: number; scope: Scope; tokenExp: number },
): Promise<Result<Reservation, CacheError>> {
	const id = crypto.randomUUID();
	const reservation: Reservation = {
		blobObject: `${scope.scope_id}/${id}/blob`,
		id,
		valueObject: `${scope.scope_id}/${id}/value`,
	};
	const statement = db
		.prepare(
			`INSERT INTO generations
			(generation_id, scope_id, state, policy_version, token_exp, lease_until, gc_after, value_object, blob_object, charged_bytes)
			VALUES (?, ?, 'uploading', ?, ?, unixepoch() + ?, unixepoch() + ?, ?, ?, ?)`,
		)
		.bind(
			id,
			scope.scope_id,
			scope.policy_version,
			tokenExp,
			LEASE_SECONDS,
			LEASE_SECONDS + GRACE_SECONDS,
			reservation.valueObject,
			reservation.blobObject,
			bytes,
		);

	const inserted = await attempt(async () => statement.run(), 'unavailable');
	return inserted.map(() => reservation);
}

/**
 * Records a multipart upload, so that cleanup can abort it when the store never finishes.
 */
export async function recordMultipart(
	db: D1Database,
	reservationId: string,
	uploadId: string,
): Promise<Result<void, CacheError>> {
	const statement = db
		.prepare(
			`UPDATE generations SET upload_id = ? WHERE generation_id = ? AND state = 'uploading' AND lease_until > unixepoch()`,
		)
		.bind(uploadId, reservationId);

	const updated = await attempt(async () => statement.run());
	return updated.andThen(({ meta }) =>
		meta.changes === 1 ? Result.ok() : fail('unavailable'),
	);
}

/**
 * Makes a finished upload readable, all at once or not at all. It fails with
 * `publication_guard` when the upload may no longer publish: its lease or its token has
 * run out, the policy has changed, or it is larger than what it reserved.
 */
export async function publish(
	db: D1Database,
	publication: Publication,
): Promise<Result<void, CacheError>> {
	const { blobId, blobSize, key, reservationId, secondaryKey, valueSize } = publication;
	const size = valueSize + blobSize;
	const statement = db
		.prepare(
			`UPDATE generations SET state = 'ready', key = ?, secondary_key = ?, blob_id = ?,
			value_size = ?, blob_size = ?, charged_bytes = ?, upload_id = NULL,
			expires_at = unixepoch() + (SELECT retention_seconds FROM scopes WHERE scope_id = generations.scope_id),
			gc_after = unixepoch() + (SELECT retention_seconds FROM scopes WHERE scope_id = generations.scope_id)
			WHERE generation_id = ? AND state = 'uploading' AND lease_until > unixepoch() AND token_exp > unixepoch()
				AND charged_bytes >= ? AND EXISTS (
					SELECT 1 FROM scopes s, deployment d WHERE s.scope_id = generations.scope_id
						AND s.policy_version = generations.policy_version AND s.enabled = 1 AND s.writes_enabled = 1
						AND d.enabled = 1 AND d.writes_enabled = 1 AND s.charged_bytes <= s.byte_limit AND d.charged_bytes <= d.byte_limit
				) RETURNING generation_id`,
		)
		.bind(
			toBlobColumn(key),
			toBlobColumn(secondaryKey),
			blobId,
			valueSize,
			blobSize,
			size,
			reservationId,
			size,
		);

	const updated = await attempt(async () => db.batch([statement]), 'unavailable');
	return updated.andThen(([result]) =>
		result?.results.length === 1 ? Result.ok() : fail('publication_guard'),
	);
}

/**
 * Gives up a reservation. It keeps its reserved bytes during the grace period, for R2
 * operations that finish late.
 */
export async function abandon(
	db: D1Database,
	reservationId: string,
): Promise<Result<void, CacheError>> {
	const statement = db
		.prepare(
			`UPDATE generations SET lease_until = min(lease_until, unixepoch()), gc_after = min(gc_after, unixepoch() + ?)
			WHERE generation_id = ? AND state = 'uploading'`,
		)
		.bind(GRACE_SECONDS, reservationId);

	const updated = await attempt(async () => statement.run());
	return updated.andThen(() => Result.ok());
}
