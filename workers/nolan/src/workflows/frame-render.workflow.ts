import { createWorker } from '@cloudflare/worker-bundler';
import wasmBytes from '@nolan/wasm/lib.wasm?bytes';
import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import { DYNAMIC_WORKER_SOURCE } from '~/dynamic-worker-source';

interface FrameResult {
	durationMs: number;
	frameIndex: number;
	hue: number;
	key: string;
	sizeBytes: number;
}

export interface FrameRenderWorkflowParams {}

export interface FrameRenderWorkflowResult {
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
			files: {
				'src/index.ts': DYNAMIC_WORKER_SOURCE,
			},
		});

		const workerCode = {
			compatibilityDate: COMPATIBILITY_DATE,
			globalOutbound: null,
			mainModule,
			modules: {
				...modules,
				'./nolan.wasm': { wasm: wasmBytes },
			},
		} satisfies WorkerLoaderWorkerCode;

		const results: Array<FrameResult> = [];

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
				async (): Promise<Array<FrameResult>> => {
					const promises = Array.from({ length: batchSize }, (_, i) => {
						const frameIndex = batchStart + i;
						const worker = this.env.LOADER.load(workerCode);

						return worker
							.getEntrypoint()
							.fetch('http://dynamic-worker/', {
								body: JSON.stringify({
									frameIndex,
									totalFrames: TOTAL_FRAMES,
									workerId: i,
								}),
								headers: { 'Content-Type': 'application/json' },
								method: 'POST',
							})
							.then(async (res) => {
								const frameBytes = await res.arrayBuffer();
								const frameIdx = parseInt(
									res.headers.get('X-Frame-Index') ?? '0',
									10,
								);
								const sizeBytes = parseInt(
									res.headers.get('X-Size-Bytes') ?? '0',
									10,
								);
								const durationMs = parseFloat(
									res.headers.get('X-Duration-Ms') ?? '0',
								);
								const hue = parseFloat(res.headers.get('X-Hue') ?? '0');

								const key = `frames/frame-${String(frameIdx).padStart(4, '0')}.png`;
								await this.env.FRAMES_BUCKET.put(key, frameBytes, {
									httpMetadata: { contentType: 'image/png' },
								});

								return {
									durationMs,
									frameIndex: frameIdx,
									hue,
									key,
									sizeBytes,
								} satisfies FrameResult;
							});
					});

					return Promise.all(promises);
				},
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
