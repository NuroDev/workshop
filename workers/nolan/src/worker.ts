import { createWorker } from '@cloudflare/worker-bundler';
import { wasmBytes } from '@nolan/wasm';

import { DYNAMIC_WORKER_SOURCE } from '~/dynamic-worker-source';

interface FrameResult {
	durationMs: number;
	frameIndex: number;
	key: string;
	sizeBytes: number;
	workerId: number;
}

const COMPATIBILITY_DATE = '2026-04-03';
const DEFAULT_FRAME_COUNT = 10;
const MAX_FRAME_COUNT = 20;

export default {
	async fetch(request, env, _ctx): Promise<Response> {
		const url = new URL(request.url);

		const frameCount = Math.min(
			Math.max(
				parseInt(
					url.searchParams.get('frames') ?? `${DEFAULT_FRAME_COUNT}`,
					10,
				),
				1,
			),
			MAX_FRAME_COUNT,
		);

		const totalStart = performance.now();

		// Bundle the dynamic worker TS source once
		const { mainModule, modules } = await createWorker({
			externals: ['./nolan.wasm'],
			files: {
				'src/index.ts': DYNAMIC_WORKER_SOURCE,
			},
		});

		// Inject the WASM module alongside the bundled JS
		const workerCode: WorkerLoaderWorkerCode = {
			compatibilityDate: COMPATIBILITY_DATE,
			globalOutbound: null,
			mainModule,
			modules: {
				...modules,
				'./nolan.wasm': { wasm: wasmBytes },
			},
		};

		// Fan out: spawn N dynamic workers in parallel to generate frames
		const generatePromises = Array.from({ length: frameCount }, (_, i) => {
			const worker = env.LOADER.load(workerCode);

			return worker
				.getEntrypoint()
				.fetch('http://dynamic-worker/', {
					body: JSON.stringify({ frameIndex: i, workerId: i }),
					headers: { 'Content-Type': 'application/json' },
					method: 'POST',
				})
				.then(async (res) => {
					const frameBytes = await res.arrayBuffer();
					return {
						durationMs: parseFloat(
							res.headers.get('X-Duration-Ms') ?? '0',
						),
						frameBytes,
						frameIndex: parseInt(
							res.headers.get('X-Frame-Index') ?? '0',
							10,
						),
						sizeBytes: parseInt(
							res.headers.get('X-Size-Bytes') ?? '0',
							10,
						),
						workerId: parseInt(
							res.headers.get('X-Worker-Id') ?? '0',
							10,
						),
					};
				});
		});

		const generated = await Promise.all(generatePromises);

		// Upload all frames to R2 in parallel
		const uploadPromises = generated.map(async (frame) => {
			const key = `frames/frame-${String(frame.frameIndex).padStart(4, '0')}.png`;

			await env.FRAMES_BUCKET.put(key, frame.frameBytes, {
				httpMetadata: { contentType: 'image/png' },
			});

			return {
				durationMs: frame.durationMs,
				frameIndex: frame.frameIndex,
				key,
				sizeBytes: frame.sizeBytes,
				workerId: frame.workerId,
			} satisfies FrameResult;
		});

		const results = await Promise.all(uploadPromises);
		const totalDurationMs =
			Math.round((performance.now() - totalStart) * 100) / 100;

		// Log results
		console.log(
			`Frame generation complete: ${frameCount} frames, ${totalDurationMs}ms total`,
		);
		for (const r of results) {
			console.log(
				`  Worker ${r.workerId}: ${r.key} (${r.sizeBytes} bytes, ${r.durationMs}ms)`,
			);
		}

		return Response.json({
			frameCount,
			results: results.sort((a, b) => a.frameIndex - b.frameIndex),
			totalDurationMs,
		});
	},
} satisfies ExportedHandler<Env>;
