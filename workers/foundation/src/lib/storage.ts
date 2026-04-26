import { env } from 'cloudflare:workers';

/**
 * Delete every avatar object stored for the given user.
 *
 * Used on account deletion. R2's `list()` returns up to 1000 objects which is
 * plenty of headroom for a single user's avatar history, so no pagination loop.
 *
 * @param userId - ID of the user whose avatars should be purged from R2.
 * @param excludeKey - Optional key to keep (e.g. the just-uploaded avatar).
 */
export async function deleteUserAvatars(
	userId: string,
	excludeKey?: string,
): Promise<void> {
	const prefix = `avatars/${userId}/`;

	const list = await env.BLOB_ASSETS.list({ prefix });
	const keys = list.objects
		.map((object) => object.key)
		.filter((key) => key !== excludeKey);
	if (keys.length === 0) return;

	await env.BLOB_ASSETS.delete(keys);
}

/**
 * Delete every data-export zip stored for the given user.
 *
 * Called during account deletion so that R2 isn't left holding a full bundle
 * of the deleted user's personal data — the DB cascade drops the rows but not
 * the objects they point at.
 *
 * @param userId - ID of the user whose export zips should be purged from R2.
 */
export async function deleteUserDataExports(userId: string): Promise<void> {
	const prefix = `exports/${userId}/`;

	const list = await env.BLOB_ASSETS.list({ prefix });
	if (list.objects.length === 0) return;

	await env.BLOB_ASSETS.delete(list.objects.map((object) => object.key));
}
