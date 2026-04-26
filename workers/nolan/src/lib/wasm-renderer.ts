import wasmModule from '@nolan/wasm/lib.wasm';

interface WasmInstance {
	generateFrame: (hue: number) => number;
	getResultPtr: () => number;
	memory: WebAssembly.Memory;
}

interface RenderResult {
	bytes: Uint8Array;
	hue: number;
}

let cached: WasmInstance | null = null;

/**
 * Lazily instantiates the (pre-compiled) WASM module on first call.
 * The module itself is compiled by the runtime at load time — runtime
 * `WebAssembly.Module(bytes)` is disallowed in the dev sandbox.
 */
function getInstance(): WasmInstance {
	if (cached) return cached;

	const instance = new WebAssembly.Instance(wasmModule);
	cached = {
		generateFrame: instance.exports.generate_frame as (hue: number) => number,
		getResultPtr: instance.exports.get_result_ptr as () => number,
		memory: instance.exports.memory as WebAssembly.Memory,
	};

	return cached;
}

/**
 * Renders a single frame using the shared per-isolate WASM instance.
 *
 * Safe to call back-to-back — the WASM uses a static result buffer, but
 * slicing the bytes is synchronous and completes before we yield to the
 * event loop.
 */
export function renderFrame(frameIndex: number, totalFrames: number): RenderResult {
	const { generateFrame, getResultPtr, memory } = getInstance();

	const hue = (frameIndex / totalFrames) * 360;
	const len = generateFrame(hue);
	const ptr = getResultPtr();

	return {
		bytes: new Uint8Array(memory.buffer, ptr, len).slice(),
		hue: Math.round(hue * 100) / 100,
	};
}
