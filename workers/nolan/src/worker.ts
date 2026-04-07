import { createWorker } from '@cloudflare/worker-bundler';
import { wasmBytes } from '@nolan/wasm';

import { DYNAMIC_WORKER_SOURCE } from '~/dynamic-worker-source';

interface FrameResult {
	durationMs: number;
	frameIndex: number;
	hue: number;
	key: string;
	sizeBytes: number;
}

const BATCH_SIZE = 20;
const COMPATIBILITY_DATE = '2026-04-03';
const FPS = 30;
const VIDEO_DURATION_SECONDS = 15;
const TOTAL_FRAMES = FPS * VIDEO_DURATION_SECONDS; // 450

export default {
	async fetch(request, env, _ctx): Promise<Response> {
		const totalStart = performance.now();

		// Bundle the dynamic worker TS source once
		const { mainModule, modules } = await createWorker({
			externals: ['./nolan.wasm'],
			files: {
				'src/index.ts': DYNAMIC_WORKER_SOURCE,
			},
		});

		const workerCode: WorkerLoaderWorkerCode = {
			compatibilityDate: COMPATIBILITY_DATE,
			globalOutbound: null,
			mainModule,
			modules: {
				...modules,
				'./nolan.wasm': { wasm: wasmBytes },
			},
		};

		const results: Array<FrameResult> = [];

		// Process frames in batches — generate and upload each batch
		// before starting the next to keep memory usage bounded
		for (let batchStart = 0; batchStart < TOTAL_FRAMES; batchStart += BATCH_SIZE) {
			const batchEnd = Math.min(batchStart + BATCH_SIZE, TOTAL_FRAMES);
			const batchSize = batchEnd - batchStart;

			console.log(
				`Batch ${Math.floor(batchStart / BATCH_SIZE) + 1}/${Math.ceil(TOTAL_FRAMES / BATCH_SIZE)}: frames ${batchStart}–${batchEnd - 1}`,
			);

			// Fan out: generate frames in parallel
			const batchPromises = Array.from(
				{ length: batchSize },
				(_, i) => {
					const frameIndex = batchStart + i;
					const worker = env.LOADER.load(workerCode);

					return worker
						.getEntrypoint()
						.fetch('http://dynamic-worker/', {
							body: JSON.stringify({ frameIndex, totalFrames: TOTAL_FRAMES, workerId: i }),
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
							const hue = parseFloat(
								res.headers.get('X-Hue') ?? '0',
							);

							// Upload to R2 immediately
							const key = `frames/frame-${String(frameIdx).padStart(4, '0')}.png`;
							await env.FRAMES_BUCKET.put(key, frameBytes, {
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
				},
			);

			const batchResults = await Promise.all(batchPromises);
			results.push(...batchResults);
		}

		const totalDurationMs =
			Math.round((performance.now() - totalStart) * 100) / 100;

		console.log(
			`Complete: ${TOTAL_FRAMES} frames (${VIDEO_DURATION_SECONDS}s @ ${FPS}fps), ${totalDurationMs}ms total`,
		);

		return Response.json({
			fps: FPS,
			frameCount: TOTAL_FRAMES,
			results: results.sort((a, b) => a.frameIndex - b.frameIndex),
			totalDurationMs,
			videoDurationSeconds: VIDEO_DURATION_SECONDS,
		});
	},
} satisfies ExportedHandler<Env>;
