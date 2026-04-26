import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';

export interface RenderQueueMessage {
	frameIndex: number;
	prefix: string;
	totalFrames: number;
}

interface FrameRenderWorkflowParams {}

interface FrameRenderWorkflowResult {
	fps: number;
	frameCount: number;
	prefix: string;
	totalDurationMs: number;
	videoDurationSeconds: number;
}

const ENQUEUE_BATCH_SIZE = 100;
const FPS = 30;
const POLL_INTERVAL_SECONDS = 2;
const POLL_MAX_ATTEMPTS = 150;
const VIDEO_DURATION_SECONDS = 15;
const TOTAL_FRAMES = FPS * VIDEO_DURATION_SECONDS;

export class FrameRenderWorkflow extends WorkflowEntrypoint<
	Env,
	FrameRenderWorkflowParams
> {
	async run(
		event: WorkflowEvent<FrameRenderWorkflowParams>,
		step: WorkflowStep,
	): Promise<FrameRenderWorkflowResult> {
		const totalStart = performance.now();
		const prefix = `frames/${event.instanceId}/`;

		await step.do('enqueue-frames', async () => {
			for (let start = 0; start < TOTAL_FRAMES; start += ENQUEUE_BATCH_SIZE) {
				const end = Math.min(start + ENQUEUE_BATCH_SIZE, TOTAL_FRAMES);
				const messages = Array.from({ length: end - start }, (_, i) => ({
					body: {
						frameIndex: start + i,
						prefix,
						totalFrames: TOTAL_FRAMES,
					} satisfies RenderQueueMessage,
				}));
				await this.env.RENDER_QUEUE.sendBatch(messages);
			}
		});

		for (let attempt = 0; attempt < POLL_MAX_ATTEMPTS; attempt++) {
			const completed = await step.do(`count-${attempt}`, async () => {
				const list = await this.env.FRAMES_BUCKET.list({ prefix });
				return list.objects.length;
			});

			if (completed >= TOTAL_FRAMES) {
				const totalDurationMs =
					Math.round((performance.now() - totalStart) * 100) / 100;
				return {
					fps: FPS,
					frameCount: completed,
					prefix,
					totalDurationMs,
					videoDurationSeconds: VIDEO_DURATION_SECONDS,
				};
			}

			await step.sleep(`wait-${attempt}`, `${POLL_INTERVAL_SECONDS} seconds`);
		}

		throw new Error(
			`Timed out waiting for ${TOTAL_FRAMES} frames at prefix ${prefix}`,
		);
	}
}
