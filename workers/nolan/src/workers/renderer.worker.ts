/**
 * Frame renderer worker — invoked dynamically by `FrameRenderWorkflow`
 * via the Worker Loader binding. Uploads the rendered frame to R2 via
 * an RPC service binding (`UPLOADER`) so the parent workflow doesn't
 * have to round-trip the bytes.
 */

import type { FrameUploader } from '~/workers/frame-uploader.worker';

import nolanWasm from './nolan.wasm';

interface FrameRequest {
	frameIndex: number;
	totalFrames: number;
	workerId: number;
}

interface FrameResponse {
	durationMs: number;
	frameIndex: number;
	hue: number;
	key: string;
	sizeBytes: number;
}

interface RendererEnv {
	BUCKET: FrameUploader;
}

const instance = new WebAssembly.Instance(nolanWasm);
const generateFrame = instance.exports.generate_frame as (hue: number) => number;
const getResultPtr = instance.exports.get_result_ptr as () => number;
const memory = instance.exports.memory as WebAssembly.Memory;

export default {
	async fetch(request, env): Promise<Response> {
		const { frameIndex, totalFrames } = await request.json<FrameRequest>();
		const start = performance.now();

		// Cycle through the full rainbow (0–360 degrees) across all frames
		const hue = (frameIndex / totalFrames) * 360;

		const len = generateFrame(hue);
		const ptr = getResultPtr();
		const frameBytes = new Uint8Array(memory.buffer, ptr, len).slice();

		const key = `frames/frame-${String(frameIndex).padStart(4, '0')}.png`;
		await env.BUCKET.put(key, frameBytes);

		const durationMs = Math.round((performance.now() - start) * 100) / 100;

		return Response.json({
			durationMs,
			frameIndex,
			hue: Math.round(hue * 100) / 100,
			key,
			sizeBytes: len,
		} satisfies FrameResponse);
	},
} satisfies ExportedHandler<RendererEnv>;
