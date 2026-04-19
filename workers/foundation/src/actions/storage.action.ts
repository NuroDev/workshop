import { createServerFn } from '@tanstack/react-start';
import { env } from 'cloudflare:workers';
import { ensureSession } from '~/actions/auth.action';

export const uploadAvatar = createServerFn({ method: 'POST' })
	.inputValidator((data: FormData) => data)
	.handler(async ({ data }) => {
		const session = await ensureSession();

		const file = data.get('file');
		if (!(file instanceof File)) throw new Error('No file provided');

		const key = `avatars/${session.user.id}/${Date.now()}-${file.name}`;

		await env.BLOB_ASSETS.put(key, file.stream(), {
			httpMetadata: {
				contentType: file.type,
			},
		});

		return {
			url: `/api/avatar/${key}`,
		};
	});

export const removeAvatar = createServerFn({ method: 'POST' }).handler(async () => {
	const session = await ensureSession();
	const image = session.user.image;

	if (image && image.startsWith('/api/avatar/')) {
		const key = image.replace('/api/avatar/', '');
		await env.BLOB_ASSETS.delete(key);
	}
});
