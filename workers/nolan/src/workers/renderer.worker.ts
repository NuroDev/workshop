/**
 * Dynamic worker source code — canonical version with types.
 *
 * This file exists for IDE support. The actual source passed to
 * `@cloudflare/worker-bundler` is in `../dynamic-worker-source.ts`.
 */
import nolanWasm from './nolan.wasm';

interface FrameRequest {
	frameIndex: number;
	totalFrames: number;
	workerId: number;
}

const instance = new WebAssembly.Instance(nolanWasm);
const generateFrame = instance.exports.generate_frame as (hue: number) => number;
const getResultPtr = instance.exports.get_result_ptr as () => number;
const memory = instance.exports.memory as WebAssembly.Memory;

export default {
	async fetch(request: Request): Promise<Response> {
		const { frameIndex, totalFrames, workerId } =
			(await request.json()) as FrameRequest;
		const start = performance.now();

		// Cycle through the full rainbow (0–360 degrees) across all frames
		const hue = (frameIndex / totalFrames) * 360;

		const len = generateFrame(hue);
		const ptr = getResultPtr();
		const frameBytes = new Uint8Array(memory.buffer, ptr, len).slice();

		const durationMs = Math.round((performance.now() - start) * 100) / 100;

		return new Response(frameBytes, {
			headers: {
				'Content-Type': 'image/png',
				'X-Duration-Ms': String(durationMs),
				'X-Frame-Index': String(frameIndex),
				'X-Hue': String(Math.round(hue * 100) / 100),
				'X-Size-Bytes': String(len),
				'X-Worker-Id': String(workerId),
			},
		});
	},
} satisfies ExportedHandler<Env>;
