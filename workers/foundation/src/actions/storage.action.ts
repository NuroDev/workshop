import { createServerFn } from '@tanstack/react-start';
import { env } from 'cloudflare:workers';
import { ensureSession } from '~/actions/auth.action';

export const removeAvatar = createServerFn({ method: 'POST' }).handler(async () => {
	const session = await ensureSession();
	const image = session.user.image;

	if (image && image.startsWith('/api/avatar/')) {
		const key = image.replace('/api/avatar/', '');
		await env.BLOB_ASSETS.delete(key);
	}
});
