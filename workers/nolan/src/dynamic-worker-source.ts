/**
 * The TypeScript source code for the dynamic worker, passed to
 * `@cloudflare/worker-bundler`'s `createWorker` for transpilation.
 *
 * The `./compute.wasm` import is marked as external during bundling
 * and injected separately as a WASM module in the host worker.
 *
 * See `./dynamic-worker/index.ts` for the canonical version with
 * proper types and IDE support.
 */
export const DYNAMIC_WORKER_SOURCE = `
import computeWasm from './compute.wasm';

const instance = new WebAssembly.Instance(computeWasm);
const fib = instance.exports.fib as (n: number) => number;

export default {
	async fetch(request: Request): Promise<Response> {
		const { n, workerId } = await request.json();
		const start = performance.now();

		const result = fib(n);

		const durationMs = Math.round((performance.now() - start) * 100) / 100;

		return Response.json({
			durationMs,
			input: n,
			result,
			workerId,
		});
	},
};
`;
