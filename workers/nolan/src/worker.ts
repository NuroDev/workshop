import { createWorker } from '@cloudflare/worker-bundler';

import { DYNAMIC_WORKER_SOURCE } from '~/dynamic-worker-source';
import { wasmBytes } from '~/wasm-bytes';

interface FanoutResult {
	durationMs: number;
	input: number;
	result: number;
	workerId: number;
}

interface Env {
	LOADER: WorkerLoader;
}

const COMPATIBILITY_DATE = '2026-04-03';
const DEFAULT_N = 35;
const DEFAULT_WORKER_COUNT = 10;
const MAX_WORKER_COUNT = 20;

export default {
	async fetch(request, env, _ctx): Promise<Response> {
		const url = new URL(request.url);

		const workerCount = Math.min(
			Math.max(
				parseInt(
					url.searchParams.get('workers') ?? `${DEFAULT_WORKER_COUNT}`,
					10,
				),
				1,
			),
			MAX_WORKER_COUNT,
		);
		const baseN = parseInt(url.searchParams.get('n') ?? `${DEFAULT_N}`, 10);

		const totalStart = performance.now();

		// Bundle the dynamic worker TS source once
		const { mainModule, modules } = await createWorker({
			externals: ['./compute.wasm'],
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
				'./compute.wasm': { wasm: wasmBytes },
			},
		};

		// Fan out: spawn N dynamic workers in parallel
		const promises = Array.from({ length: workerCount }, (_, i) => {
			const worker = env.LOADER.load(workerCode);

			return worker
				.getEntrypoint()
				.fetch('http://dynamic-worker/', {
					body: JSON.stringify({ n: baseN + i, workerId: i }),
					headers: { 'Content-Type': 'application/json' },
					method: 'POST',
				})
				.then((res) => res.json() as Promise<FanoutResult>);
		});

		const results = await Promise.all(promises);
		const totalDurationMs = Math.round((performance.now() - totalStart) * 100) / 100;

		// Log results
		console.log(
			`Fan-out complete: ${workerCount} workers, ${totalDurationMs}ms total`,
		);
		for (const r of results) {
			console.log(
				`  Worker ${r.workerId}: fib(${r.input}) = ${r.result} (${r.durationMs}ms)`,
			);
		}

		return Response.json(
			{
				results: results.sort((a, b) => a.workerId - b.workerId),
				totalDurationMs,
				workerCount,
			},
			{ headers: { 'Content-Type': 'application/json' } },
		);
	},
} satisfies ExportedHandler<Env>;
