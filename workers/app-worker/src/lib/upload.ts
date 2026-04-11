import {
	createUploadHandler,
	RejectUpload,
	route,
} from '@nurodev/better-r2-upload/server';
import { env, waitUntil } from 'cloudflare:workers';
import { getAuth } from '~/lib/auth/server';
import { deleteUserAvatars } from '~/lib/storage';

export const upload = createUploadHandler(env.R2_BUCKET, {
	keyPrefix: 'uploads/',
	routes: {
		avatar: route<{ userId: string }>({
			fileTypes: ['image/*'],
			maxFileSize: 1024 * 1024 * 2, // 2MB
			onAfterUpload: async ({ file, metadata }) => {
				waitUntil(deleteUserAvatars(metadata.userId, file.key));

				return {
					metadata: {
						url: `/api/avatar/${file.key}`,
					},
				};
			},
			onBeforeUpload: async ({ req }) => {
				const auth = getAuth();

				const session = await auth.api.getSession({ headers: req.headers });
				if (!session) throw new RejectUpload('Unauthorized');

				return {
					generateKey: (file) =>
						`avatars/${session.user.id}/${Date.now()}-${file.name}`,
					metadata: {
						userId: session.user.id,
					},
				};
			},
		}),
	},
});
