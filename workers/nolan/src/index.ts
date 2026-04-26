import { Hono } from 'hono';

export { FrameUploader } from '~/workers/frame-uploader.worker';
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
} satisfies ExportedHandler<Env>;
