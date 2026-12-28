import { env } from 'cloudflare:workers';
import { beforeEach, describe, it } from 'vite-plus/test';

import {
	abandon,
	getScope,
	publish,
	recordMultipart,
	reserve,
	selectBlob,
	selectEntries,
} from '#/lib/database.ts';
import type { ErrorCode } from '#/lib/errors.ts';
import { bytesOf } from '#/tests/helpers/bytes.ts';
import {
	buildPublication,
	getUnixTime,
	KEY,
	publishEntry,
	reserveBytes,
	SCOPE_ID,
	SECONDARY_KEY,
} from '#/tests/helpers/entries.ts';
import { getCode } from '#/tests/helpers/result.ts';
import { resetStorage, sql } from '#/tests/helpers/storage.ts';

const EMPTY = new Uint8Array();

const COUNTERS = `SELECT s.charged_bytes AS scope_bytes, s.entry_count AS scope_entries,
	s.association_count AS scope_associations, d.charged_bytes AS deployment_bytes,
	d.entry_count AS deployment_entries, d.association_count AS deployment_associations
	FROM scopes s, deployment d WHERE s.scope_id = 'workshop'`;

async function select(
	key = KEY,
	secondaryKey = SECONDARY_KEY,
	scopeId = SCOPE_ID,
): Promise<Array<string | null> | ErrorCode | Uint8Array> {
	const selected = await selectEntries(env.INDEX, scopeId, {
		key,
		secondaryKey,
	});
	if (selected.isErr()) return selected.error.code;

	const selection = selected.value;
	return selection.kind === 'exact'
		? selection.entries.map((entry) => entry.blob_id)
		: selection.key;
}

beforeEach(resetStorage);

describe('the migrations', () => {
	it('register the namespace of this repository', async ({ expect }) => {
		const scopes = await sql('SELECT * FROM scopes');
		expect(scopes).toEqual([
			expect.objectContaining({
				branch: 'refs/heads/main',
				enabled: 1,
				endpoint: 'https://vp-remote-cache.nuro.workers.dev/projects/workshop',
				entries_per_key: 8,
				pull_requests: 0,
				repository: 'NuroDev/workshop',
				repository_id: '1195151822',
				repository_owner_id: '4991309',
				retention_seconds: 7 * 24 * 60 * 60,
				scope_id: 'workshop',
				writes_enabled: 1,
			}),
		]);
	});
});

describe('`getScope`', () => {
	it('returns the policy of a namespace', async ({ expect }) => {
		const scope = await getScope(env.INDEX, SCOPE_ID);
		expect(scope.unwrapOr(null)).toMatchObject({
			policy_version: 1,
			pull_requests: false,
			writes_enabled: true,
		});
	});

	it.for([
		{
			statement: 'UPDATE scopes SET writes_enabled = 0',
			table: 'namespace',
		},
		{
			statement: 'UPDATE deployment SET writes_enabled = 0',
			table: 'deployment',
		},
	])('turns writes off when the $table does', async ({ statement }, { expect }) => {
		await sql(statement);

		const scope = await getScope(env.INDEX, SCOPE_ID);
		expect(scope.unwrapOr(null)?.writes_enabled).toBe(false);
	});

	it.for([
		{
			reason: 'is not registered',
			statement: 'DELETE FROM scopes',
		},
		{
			reason: 'is turned off',
			statement: 'UPDATE scopes SET enabled = 0',
		},
		{
			reason: 'is in a deployment that is turned off',
			statement: 'UPDATE deployment SET enabled = 0',
		},
	])('does not find a namespace that $reason', async ({ statement }, { expect }) => {
		await sql(statement);

		const scope = await getScope(env.INDEX, SCOPE_ID);
		expect(getCode(scope)).toBe('unknown_scope');
	});

	it.for([
		{
			reason: 'the query fails',
			statement: 'ALTER TABLE deployment RENAME TO gone',
		},
		{
			reason: 'a row has another shape',
			statement: `UPDATE scopes SET policy_version = 'one'`,
		},
	])('is unavailable when $reason', async ({ statement }, { expect }) => {
		await sql(statement);

		const scope = await getScope(env.INDEX, SCOPE_ID);
		expect(getCode(scope)).toBe('unavailable');
	});
});

describe('`selectEntries`', () => {
	it('returns the entries of a key, with the newest first', async ({ expect }) => {
		const first = await publishEntry();
		const second = await publishEntry();

		const selected = await select();
		expect(selected).toEqual([second, first]);
	});

	it('falls back to the key that last used the secondary key', async ({ expect }) => {
		await publishEntry({
			key: bytesOf('older'),
		});
		await publishEntry({
			key: bytesOf('newer'),
		});

		const selected = await select();
		expect(selected).toEqual(bytesOf('newer'));
	});

	it('keeps keys that are empty or not text apart', async ({ expect }) => {
		const binaryKey = Uint8Array.of(0xff, 0x00);
		const emptyId = await publishEntry({
			key: EMPTY,
			secondaryKey: EMPTY,
		});
		const binaryId = await publishEntry({
			key: binaryKey,
			secondaryKey: binaryKey,
		});

		const selected = await Promise.all([
			select(EMPTY, EMPTY),
			select(binaryKey, EMPTY),
			select(KEY, EMPTY),
			select(KEY, binaryKey),
		]);
		expect(selected).toEqual([[emptyId], [binaryId], EMPTY, binaryKey]);
	});

	it.for([
		{
			reason: 'it never stored',
			statement: 'DELETE FROM generations',
		},
		{
			reason: 'whose entries have expired',
			statement: 'UPDATE generations SET expires_at = unixepoch()',
		},
		{
			reason: 'of a namespace that is turned off',
			statement: 'UPDATE scopes SET enabled = 0',
		},
		{
			reason: 'of a deployment that is turned off',
			statement: 'UPDATE deployment SET enabled = 0',
		},
	])('misses a key $reason', async ({ statement }, { expect }) => {
		await publishEntry();
		await sql(statement);

		const exact = await select();
		expect(exact).toBe('miss');

		const fallback = await select(bytesOf('other'));
		expect(fallback).toBe('miss');
	});

	it('does not read the entries of another namespace', async ({ expect }) => {
		await publishEntry();
		await sql(`INSERT INTO scopes (scope_id, endpoint, repository, repository_id, repository_owner_id, branch)
			VALUES ('other', 'https://cache.example.com/projects/other', 'owner/other', '1', '2', 'refs/heads/main')`);

		const selected = await select(KEY, SECONDARY_KEY, 'other');
		expect(selected).toBe('miss');
	});

	it('is unavailable when the query fails', async ({ expect }) => {
		await sql('DROP TABLE associations');

		const selected = await select();
		expect(selected).toBe('unavailable');
	});
});

describe('`publish`', () => {
	it('retires the oldest entries of a key past the limit', async ({ expect }) => {
		await sql('UPDATE scopes SET entries_per_key = 2');
		const first = await publishEntry();
		const second = await publishEntry();
		const third = await publishEntry();

		const selected = await select();
		expect(selected).toEqual([third, second]);

		const retired = await selectBlob(env.INDEX, SCOPE_ID, first);
		expect(getCode(retired)).toBeNull();

		const counters = await sql(COUNTERS);
		expect(counters).toMatchObject([
			{
				deployment_entries: 1,
				scope_entries: 1,
			},
		]);
	});

	it('gives no place to an expired entry when it retires entries', async ({
		expect,
	}) => {
		await sql('UPDATE scopes SET entries_per_key = 2');
		const first = await publishEntry();
		const second = await publishEntry();
		await sql(
			'UPDATE generations SET expires_at = unixepoch() WHERE blob_id = ?',
			second,
		);
		const third = await publishEntry();

		const selected = await select();
		expect(selected).toEqual([third, first]);
	});

	it('charges the bytes that a store used, not what it reserved', async ({
		expect,
	}) => {
		const reservation = await reserveBytes(100);
		const reserved = await sql(COUNTERS);
		expect(reserved).toMatchObject([
			{
				deployment_bytes: 100,
				scope_bytes: 100,
			},
		]);

		const published = await publish(
			env.INDEX,
			buildPublication(reservation, {
				blobId: crypto.randomUUID(),
				blobSize: 5,
			}),
		);
		expect(getCode(published)).toBeNull();

		const charged = await sql(COUNTERS);
		expect(charged).toEqual([
			{
				deployment_associations: 1,
				deployment_bytes: 15,
				deployment_entries: 1,
				scope_associations: 1,
				scope_bytes: 15,
				scope_entries: 1,
			},
		]);
	});

	it.for([
		{
			reason: 'its lease has run out',
			statement: `UPDATE generations SET lease_until = unixepoch() WHERE state = 'uploading'`,
		},
		{
			reason: 'its token has expired',
			statement: `UPDATE generations SET token_exp = unixepoch() WHERE state = 'uploading'`,
		},
		{
			reason: 'it is larger than what it reserved',
			statement: `UPDATE generations SET charged_bytes = 9 WHERE state = 'uploading'`,
		},
		{
			reason: 'cleanup has claimed it',
			statement: `UPDATE generations SET state = 'deleting' WHERE state = 'uploading'`,
		},
		{
			reason: 'the policy of the namespace has changed',
			statement: `UPDATE scopes SET branch = 'refs/heads/next'`,
		},
		{
			reason: 'pull requests have been turned on',
			statement: 'UPDATE scopes SET pull_requests = 1',
		},
		{
			reason: 'the deployment is turned off',
			statement: 'UPDATE deployment SET enabled = 0',
		},
		{
			reason: 'writes to the deployment are turned off',
			statement: 'UPDATE deployment SET writes_enabled = 0',
		},
		{
			reason: 'the deployment is over its size limit',
			statement: 'UPDATE deployment SET byte_limit = 1',
		},
	])('refuses an upload when $reason', async ({ statement }, { expect }) => {
		await publishEntry({
			key: bytesOf('kept'),
		});
		const reservation = await reserveBytes();
		await sql(statement);

		const published = await publish(env.INDEX, buildPublication(reservation));
		expect(getCode(published)).toBe('publication_guard');

		const entries = await sql('SELECT key FROM entries');
		expect(entries).toEqual([
			{
				key: Array.from(bytesOf('kept')),
			},
		]);

		const associations = await sql('SELECT target_key FROM associations');
		expect(associations).toEqual([
			{
				target_key: Array.from(bytesOf('kept')),
			},
		]);
	});

	it.for([
		{
			limit: 'entries of the namespace',
			statement: 'UPDATE scopes SET entry_limit = 1',
		},
		{
			limit: 'entries of the deployment',
			statement: 'UPDATE deployment SET entry_limit = 1',
		},
		{
			limit: 'associations of the namespace',
			statement: 'UPDATE scopes SET association_limit = 1',
		},
		{
			limit: 'associations of the deployment',
			statement: 'UPDATE deployment SET association_limit = 1',
		},
	])(
		'changes nothing when the $limit are at their limit',
		async ({ statement }, { expect }) => {
			await publishEntry();
			await sql(statement);
			const before = await sql(COUNTERS);

			const reservation = await reserveBytes();
			const refused = await publish(
				env.INDEX,
				buildPublication(reservation, {
					key: bytesOf('other'),
					secondaryKey: bytesOf('other'),
				}),
			);
			expect(getCode(refused)).toBe('unavailable');

			const selected = await select(bytesOf('other'), bytesOf('other'));
			expect(selected).toBe('miss');

			const after = await sql(COUNTERS);
			expect(after).toEqual([
				{
					...before[0],
					deployment_bytes: 110,
					scope_bytes: 110,
				},
			]);

			const again = await publishEntry();
			const entries = await select();
			expect(entries).toEqual([again, expect.any(String)]);
		},
	);
});

describe('`reserve`', () => {
	it.for([
		{
			reason: 'the namespace is full',
			statement: 'UPDATE scopes SET byte_limit = 99',
		},
		{
			reason: 'the deployment is full',
			statement: 'UPDATE deployment SET byte_limit = 99',
		},
		{
			reason: 'writes to the namespace are turned off',
			statement: 'UPDATE scopes SET writes_enabled = 0',
		},
	])('is unavailable when $reason', async ({ statement }, { expect }) => {
		const scope = await getScope(env.INDEX, SCOPE_ID);
		await sql(statement);

		const reserved = await scope.andThenAsync(async (value) =>
			reserve(env.INDEX, {
				bytes: 100,
				scope: value,
				tokenExp: getUnixTime() + 300,
			}),
		);
		expect(getCode(reserved)).toBe('unavailable');
	});

	it('names its objects after the namespace', async ({ expect }) => {
		const { blobObject, id, valueObject } = await reserveBytes();
		expect(blobObject).toBe(`workshop/${id}/blob`);
		expect(valueObject).toBe(`workshop/${id}/value`);
	});
});

describe('`recordMultipart`', () => {
	it('records the upload for cleanup', async ({ expect }) => {
		const { id } = await reserveBytes();

		const recorded = await recordMultipart(env.INDEX, id, 'upload');
		expect(getCode(recorded)).toBeNull();

		const generations = await sql('SELECT upload_id FROM generations');
		expect(generations).toEqual([
			{
				upload_id: 'upload',
			},
		]);
	});

	it('is unavailable after the reservation is given up', async ({ expect }) => {
		const { id } = await reserveBytes();
		const abandoned = await abandon(env.INDEX, id);
		expect(getCode(abandoned)).toBeNull();

		const recorded = await recordMultipart(env.INDEX, id, 'upload');
		expect(getCode(recorded)).toBe('unavailable');
	});
});

describe('`selectBlob`', () => {
	it.for([
		{
			reason: 'a live entry',
			statement: 'UPDATE generations SET expires_at = unixepoch() + 60',
		},
		{
			reason: 'a retired entry in its grace period',
			statement: `UPDATE generations SET state = 'retired', gc_after = unixepoch() + 60`,
		},
	])('finds the blob of $reason', async ({ statement }, { expect }) => {
		const blobId = await publishEntry();
		await sql(statement);

		const found = await selectBlob(env.INDEX, SCOPE_ID, blobId);
		expect(found.unwrapOr(null)?.blob_id).toBe(blobId);
	});

	it.for([
		{
			reason: 'an expired entry',
			statement: 'UPDATE generations SET expires_at = unixepoch()',
		},
		{
			reason: 'a retired entry after its grace period',
			statement: `UPDATE generations SET state = 'retired', gc_after = unixepoch()`,
		},
		{
			reason: 'a namespace that is turned off',
			statement: 'UPDATE scopes SET enabled = 0',
		},
		{
			reason: 'a deployment that is turned off',
			statement: 'UPDATE deployment SET enabled = 0',
		},
	])('does not find the blob of $reason', async ({ statement }, { expect }) => {
		const blobId = await publishEntry();
		await sql(statement);

		const found = await selectBlob(env.INDEX, SCOPE_ID, blobId);
		expect(getCode(found)).toBe('blob_missing');
	});

	it('does not find a blob through another namespace', async ({ expect }) => {
		const blobId = await publishEntry();

		const found = await selectBlob(env.INDEX, 'other', blobId);
		expect(getCode(found)).toBe('blob_missing');
	});
});
