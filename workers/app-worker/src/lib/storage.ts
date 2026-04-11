import { env } from 'cloudflare:workers';

/**
 * Delete every avatar object stored for the given user.
 *
 * Used on account deletion. R2's `list()` returns up to 1000 objects which is
 * plenty of headroom for a single user's avatar history, so no pagination loop.
 */
export async function deleteUserAvatars(
	userId: string,
	excludeKey?: string,
): Promise<void> {
	const prefix = `avatars/${userId}/`;
	const list = await env.R2_BUCKET.list({ prefix });

	const keys = list.objects
		.map((object) => object.key)
		.filter((key) => key !== excludeKey);
	if (keys.length === 0) return;

	await env.R2_BUCKET.delete(keys);
}
