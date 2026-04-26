import { createWorker } from '@cloudflare/worker-bundler';
import wasmBytes from '@nolan/wasm/lib.wasm?bytes';
import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import dynamicWorkerSource from '~/workers/renderer.worker?raw';

interface FrameResult {
	durationMs: number;
	frameIndex: number;
	hue: number;
	key: string;
	sizeBytes: number;
}

interface FrameRenderWorkflowParams {}

interface FrameRenderWorkflowResult {
	fps: number;
	frameCount: number;
	results: Array<FrameResult>;
	totalDurationMs: number;
	videoDurationSeconds: number;
}

const BATCH_SIZE = 20;
const COMPATIBILITY_DATE = '2026-04-03';
const FPS = 30;
const VIDEO_DURATION_SECONDS = 15;
const TOTAL_FRAMES = FPS * VIDEO_DURATION_SECONDS;

export class FrameRenderWorkflow extends WorkflowEntrypoint<
	Env,
	FrameRenderWorkflowParams
> {
	async run(
		_event: WorkflowEvent<FrameRenderWorkflowParams>,
		step: WorkflowStep,
	): Promise<FrameRenderWorkflowResult> {
		const totalStart = performance.now();

		const { mainModule, modules } = await createWorker({
			externals: ['./nolan.wasm'],
			files: { 'src/index.ts': dynamicWorkerSource },
		});

		const workerCode = {
			compatibilityDate: COMPATIBILITY_DATE,
			env: {
				BUCKET: this.ctx.exports.FrameUploader({}),
			},
			globalOutbound: null,
			mainModule,
			modules: {
				...modules,
				'./nolan.wasm': {
					wasm: wasmBytes,
				},
			},
		} satisfies WorkerLoaderWorkerCode;

		const results = new Array<FrameResult>();
		for (let batchStart = 0; batchStart < TOTAL_FRAMES; batchStart += BATCH_SIZE) {
			const batchEnd = Math.min(batchStart + BATCH_SIZE, TOTAL_FRAMES);
			const batchIndex = Math.floor(batchStart / BATCH_SIZE);
			const batchSize = batchEnd - batchStart;

			const batchResults = await step.do(
				`render-batch-${batchIndex}`,
				{
					retries: { backoff: 'exponential', delay: '2 seconds', limit: 3 },
					timeout: '5 minutes',
				},
				async (): Promise<Array<FrameResult>> =>
					Promise.all(
						Array.from({ length: batchSize }, async (_, i) => {
							const frameIndex = batchStart + i;

							const workerStub = this.env.LOADER.load(workerCode);
							const worker = workerStub.getEntrypoint();

							const response = await worker.fetch(
								'http://dynamic-worker/',
								{
									body: JSON.stringify({
										frameIndex,
										totalFrames: TOTAL_FRAMES,
										workerId: i,
									}),
									headers: {
										'Content-Type': 'application/json',
									},
									method: 'POST',
								},
							);

							return await response.json<FrameResult>();
						}),
					),
			);

			results.push(...batchResults);
		}

		const totalDurationMs = Math.round((performance.now() - totalStart) * 100) / 100;

		return {
			fps: FPS,
			frameCount: TOTAL_FRAMES,
			results: results.sort((a, b) => a.frameIndex - b.frameIndex),
			totalDurationMs,
			videoDurationSeconds: VIDEO_DURATION_SECONDS,
		};
	}
}
