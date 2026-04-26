import { WorkerEntrypoint } from 'cloudflare:workers';

/**
 * RPC wrapper over the parent worker's R2 binding. Worker Loader can't
 * pass an `R2Bucket` directly into a dynamic Worker (only structured-
 * clonable types and service bindings cross the boundary), so the
 * renderer worker calls back into this entrypoint instead.
 *
 * See: https://developers.cloudflare.com/dynamic-workers/usage/bindings/
 */
export class FrameUploader extends WorkerEntrypoint<Env> {
	async put(key: string, bytes: Uint8Array): Promise<void> {
		await this.env.FRAMES_BUCKET.put(key, bytes, {
			httpMetadata: { contentType: 'image/png' },
		});
	}
}
