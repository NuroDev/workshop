import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { deleteUserAvatars, deleteUserDataExports } from '~/lib/storage';

async function wipeBucket(): Promise<void> {
	const list = await env.BLOB_ASSETS.list({});
	if (list.objects.length <= 0) return;

	await env.BLOB_ASSETS.delete(list.objects.map((o) => o.key));
}

describe('deleteUserAvatars', () => {
	beforeEach(wipeBucket);

	it('removes every avatar stored under the user prefix', async () => {
		await env.BLOB_ASSETS.put('avatars/user-a/1.png', 'x');
		await env.BLOB_ASSETS.put('avatars/user-a/2.png', 'x');
		await env.BLOB_ASSETS.put('avatars/user-b/1.png', 'x');

		await deleteUserAvatars('user-a');

		const remaining = await env.BLOB_ASSETS.list({});
		expect(remaining.objects.map((o) => o.key)).toEqual(['avatars/user-b/1.png']);
	});

	it('is a no-op when the user has no avatars', async () => {
		await expect(deleteUserAvatars('missing')).resolves.toBeUndefined();
	});
});

describe('deleteUserDataExports', () => {
	beforeEach(wipeBucket);

	it('removes every export stored under the user prefix', async () => {
		await env.BLOB_ASSETS.put('exports/user-a/abc.zip', 'x');
		await env.BLOB_ASSETS.put('exports/user-a/def.zip', 'x');
		await env.BLOB_ASSETS.put('exports/user-b/abc.zip', 'x');

		await deleteUserDataExports('user-a');

		const remaining = await env.BLOB_ASSETS.list({});
		expect(remaining.objects.map((o) => o.key).sort()).toEqual([
			'exports/user-b/abc.zip',
		]);
	});

	it('does not touch objects outside the exports prefix', async () => {
		await env.BLOB_ASSETS.put('avatars/user-a/1.png', 'x');
		await env.BLOB_ASSETS.put('exports/user-a/abc.zip', 'x');

		await deleteUserDataExports('user-a');

		const remaining = await env.BLOB_ASSETS.list({});
		expect(remaining.objects.map((o) => o.key)).toEqual(['avatars/user-a/1.png']);
	});
});
