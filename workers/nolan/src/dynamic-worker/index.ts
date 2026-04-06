/**
 * Dynamic worker source code.
 *
 * This file is read as a string and passed to `@cloudflare/worker-bundler`'s
 * `createWorker` for transpilation. The `./compute.wasm` import is marked as
 * external during bundling and injected separately as a WASM module.
 */
import computeWasm from './compute.wasm';

interface FibRequest {
	n: number;
	workerId: number;
}

const instance = new WebAssembly.Instance(computeWasm);
const fib = instance.exports.fib as (n: number) => number;

export default {
	async fetch(request: Request): Promise<Response> {
		const { n, workerId } = (await request.json()) as FibRequest;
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
