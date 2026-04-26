import { Hono } from 'hono';
import { renderFrame } from '~/lib/wasm-renderer';
import type { RenderQueueMessage } from '~/workflows/frame-render.workflow';

export { FrameRenderWorkflow } from '~/workflows/frame-render.workflow';

const app = new Hono<{ Bindings: Env }>()
	.post('/', async (c) => {
		const instance = await c.env.RENDER_WORKFLOW.create();
		const status = await instance.status();
		const url = new URL(c.req.url);

		return c.json(
			{
				id: instance.id,
				status,
				statusUrl: `${url.origin}/status/${instance.id}`,
			},
			202,
		);
	})
	.get('/status/:id', async (c) => {
		const id = c.req.param('id');
		const instance = await c.env.RENDER_WORKFLOW.get(id);
		const status = await instance.status();
		return c.json({
			id,
			status,
		});
	});

export default {
	fetch: app.fetch,
	queue: async (batch, env): Promise<void> => {
		await Promise.all(
			batch.messages.map(async (message) => {
				try {
					const { frameIndex, prefix, totalFrames } = message.body;
					const { bytes } = renderFrame(frameIndex, totalFrames);

					const key = `${prefix}frame-${String(frameIndex).padStart(4, '0')}.png`;
					await env.FRAMES_BUCKET.put(key, bytes, {
						httpMetadata: {
							contentType: 'image/png',
						},
					});

					message.ack();
				} catch (err) {
					console.error(
						'render-frame failed',
						{
							body: message.body,
							messageId: message.id,
						},
						err,
					);
					message.retry();
				}
			}),
		);
	},
} satisfies ExportedHandler<Env, RenderQueueMessage>;
