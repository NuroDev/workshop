import { env } from 'cloudflare:workers';

/**
 * Delete every avatar object stored for the given user.
 *
 * Used on account deletion. R2's `list()` returns up to 1000 objects which is
 * plenty of headroom for a single user's avatar history, so no pagination loop.
 */
export async function deleteUserAvatars(userId: string): Promise<void> {
	const prefix = `avatars/${userId}/`;
	const list = await env.BLOB_ASSETS.list({ prefix });
	if (list.objects.length === 0) return;
	await env.BLOB_ASSETS.delete(list.objects.map((object) => object.key));
}
