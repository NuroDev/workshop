import { env } from 'cloudflare:workers';
import { beforeEach, describe, it } from 'vite-plus/test';

import { cleanup } from '#/lib/cleanup.ts';
import { abandon, publish, recordMultipart } from '#/lib/database.ts';
import { PART_SIZE } from '#/lib/limits.ts';
import { overrideBucket } from '#/tests/helpers/bucket.ts';
import { bytesOf } from '#/tests/helpers/bytes.ts';
import {
	buildPublication,
	KEY,
	publishEntry,
	reserveBytes,
	SECONDARY_KEY,
} from '#/tests/helpers/entries.ts';
import { getCode } from '#/tests/helpers/result.ts';
import { listObjects, resetStorage, sql } from '#/tests/helpers/storage.ts';

interface Totals {
	association_count: number;
	charged_bytes: number;
	entry_count: number;
	generations: number;
}

const EMPTY = {
	association_count: 0,
	charged_bytes: 0,
	entry_count: 0,
	generations: 0,
} as const satisfies Totals;

async function getTotals(): Promise<Totals | undefined> {
	const [totals] = await sql<Totals>(
		`SELECT association_count, charged_bytes, entry_count,
		(SELECT count(*) FROM generations) AS generations FROM deployment`,
	);
	return totals;
}

function failAborts(message: string): R2Bucket {
	return overrideBucket({
		resumeMultipartUpload: (key, uploadId) => {
			const upload = env.ARTIFACTS.resumeMultipartUpload(key, uploadId);
			upload.abort = async () => {
				throw new Error(message);
			};
			return upload;
		},
	});
}

beforeEach(resetStorage);

describe('`cleanup`', () => {
	it('deletes an expired entry with its objects and its association', async ({
		expect,
	}) => {
		await publishEntry();
		await sql('UPDATE generations SET expires_at = 0, gc_after = 0');

		const cleaned = await cleanup(env);
		expect(getCode(cleaned)).toBeNull();

		const totals = await getTotals();
		expect(totals).toEqual(EMPTY);

		const objects = await listObjects();
		expect(objects).toEqual([]);
	});

	it('leaves a live entry alone', async ({ expect }) => {
		await publishEntry();
		const before = await getTotals();

		const cleaned = await cleanup(env);
		expect(getCode(cleaned)).toBeNull();

		const after = await getTotals();
		expect(after).toEqual(before);

		const objects = await listObjects();
		expect(objects).toHaveLength(2);
	});

	it('deletes a retired entry, and keeps the entries that replaced it', async ({
		expect,
	}) => {
		await sql('UPDATE scopes SET entries_per_key = 1');
		await publishEntry();
		const kept = await publishEntry();
		await sql(`UPDATE generations SET gc_after = 0 WHERE state = 'retired'`);
		await cleanup(env);

		const generations = await sql('SELECT blob_id, state FROM generations');
		expect(generations).toEqual([
			{
				blob_id: kept,
				state: 'ready',
			},
		]);

		const objects = await listObjects();
		expect(objects).toHaveLength(2);
	});

	it('deletes an abandoned upload after its grace period', async ({ expect }) => {
		const { id, valueObject } = await reserveBytes();
		await env.ARTIFACTS.put(valueObject, 'late');
		await abandon(env.INDEX, id);
		await cleanup(env);

		const during = await getTotals();
		expect(during).toMatchObject({
			charged_bytes: 100,
			generations: 1,
		});

		await sql('UPDATE generations SET gc_after = gc_after - 10 * 60');
		await cleanup(env);

		const after = await getTotals();
		expect(after).toEqual(EMPTY);

		const objects = await listObjects();
		expect(objects).toEqual([]);
	});

	it('aborts the multipart upload that a store left behind', async ({ expect }) => {
		const { blobObject, id } = await reserveBytes();
		const upload = await env.ARTIFACTS.createMultipartUpload(blobObject);
		const part = await upload.uploadPart(1, new Uint8Array(PART_SIZE));
		await recordMultipart(env.INDEX, id, upload.uploadId);
		await sql('UPDATE generations SET gc_after = 0');
		await cleanup(env);

		const totals = await getTotals();
		expect(totals).toEqual(EMPTY);
		await expect(upload.complete([part])).rejects.toThrow(/10024/u);
	});

	it('keeps an upload that it cannot abort, for a later run', async ({ expect }) => {
		const { blobObject, id } = await reserveBytes();
		const upload = await env.ARTIFACTS.createMultipartUpload(blobObject);
		await recordMultipart(env.INDEX, id, upload.uploadId);
		await sql('UPDATE generations SET gc_after = 0');

		const failed = await cleanup({
			ARTIFACTS: failAborts('abortMultipartUpload: Internal error. (10001)'),
			INDEX: env.INDEX,
		});
		expect(getCode(failed)).toBeNull();

		const generations = await sql('SELECT charged_bytes, upload_id FROM generations');
		expect(generations).toEqual([
			{
				charged_bytes: 100,
				upload_id: upload.uploadId,
			},
		]);

		await sql('UPDATE generations SET gc_after = 0');
		await cleanup(env);

		const totals = await getTotals();
		expect(totals).toEqual(EMPTY);
	});

	it('deletes a generation whose upload is already gone', async ({ expect }) => {
		await publishEntry();
		await sql(`UPDATE generations SET upload_id = 'completed', gc_after = 0`);
		await cleanup({
			ARTIFACTS: failAborts(
				'abortMultipartUpload: The specified multipart upload does not exist. (10024)',
			),
			INDEX: env.INDEX,
		});

		const totals = await getTotals();
		expect(totals).toEqual(EMPTY);
	});

	it('keeps the charge of a generation until its objects are deleted', async ({
		expect,
	}) => {
		await publishEntry();
		await sql('UPDATE generations SET gc_after = 0');
		await cleanup({
			ARTIFACTS: overrideBucket({
				delete: async () => {
					throw new Error('Broken');
				},
			}),
			INDEX: env.INDEX,
		});

		const failed = await getTotals();
		expect(failed).toMatchObject({
			charged_bytes: 10,
			generations: 1,
		});

		await cleanup(env);
		const claimed = await getTotals();
		expect(claimed).toEqual(failed);

		await sql('UPDATE generations SET gc_after = 0');
		await cleanup(env);
		const retried = await getTotals();
		expect(retried).toEqual(EMPTY);
	});

	it('leaves a generation that another run has claimed since', async ({ expect }) => {
		await publishEntry();
		await sql('UPDATE generations SET gc_after = 0');
		await cleanup({
			ARTIFACTS: overrideBucket({
				delete: async () => {
					await sql(`UPDATE generations SET gc_claim = 'later run'`);
				},
			}),
			INDEX: env.INDEX,
		});

		const totals = await getTotals();
		expect(totals).toMatchObject({
			generations: 1,
		});
	});

	it('keeps an entry that a store publishes for the same key meanwhile', async ({
		expect,
	}) => {
		await publishEntry();
		await sql('UPDATE generations SET expires_at = 0, gc_after = 0');
		await cleanup({
			ARTIFACTS: overrideBucket({
				delete: async (objects) => {
					await publishEntry();
					await env.ARTIFACTS.delete(objects);
				},
			}),
			INDEX: env.INDEX,
		});

		const totals = await getTotals();
		expect(totals).toEqual({
			association_count: 1,
			charged_bytes: 10,
			entry_count: 1,
			generations: 1,
		});

		const objects = await listObjects();
		expect(objects).toHaveLength(2);
	});

	it('deletes at most 16 generations in one run', async ({ expect }) => {
		await Promise.all(
			Array.from(
				{
					length: 18,
				},
				async () => reserveBytes(1),
			),
		);
		await sql('UPDATE generations SET gc_after = 0');
		await cleanup(env);

		const first = await getTotals();
		expect(first?.generations).toBe(2);

		await cleanup(env);
		const second = await getTotals();
		expect(second).toEqual(EMPTY);
	});

	it('moves through the associations, and deletes the ones without an entry', async ({
		expect,
	}) => {
		await Promise.all(
			Array.from(
				{
					length: 20,
				},
				async (_, index) =>
					publishEntry({
						key: KEY,
						secondaryKey: Uint8Array.of(index),
					}),
			),
		);
		await publishEntry({
			key: bytesOf('stale'),
			secondaryKey: SECONDARY_KEY,
		});
		await sql(
			`UPDATE generations SET gc_after = 0 WHERE key = ?`,
			bytesOf('stale').buffer,
		);

		await cleanup(env);
		const first = await getTotals();
		expect(first?.association_count).toBe(21);

		await cleanup(env);
		const second = await getTotals();
		expect(second?.association_count).toBe(20);

		await cleanup(env);
		const [cursor] = await sql('SELECT scope_id, secondary_key FROM maintenance');
		expect(cursor).toEqual({
			scope_id: '',
			secondary_key: [],
		});
	});

	it.for([
		{
			table: 'generations',
		},
		{
			table: 'associations',
		},
		{
			table: 'maintenance',
		},
	])('fails when it cannot read `$table`', async ({ table }, { expect }) => {
		await sql(`ALTER TABLE ${table} RENAME TO gone`);

		const cleaned = await cleanup(env);
		expect(getCode(cleaned)).toBe('unavailable');
	});

	it('does not touch an upload that is still running', async ({ expect }) => {
		const reservation = await reserveBytes();
		await cleanup(env);

		const published = await publish(env.INDEX, buildPublication(reservation));
		expect(getCode(published)).toBeNull();
	});
});
