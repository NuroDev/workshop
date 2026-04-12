import path from 'node:path';

import { build } from 'esbuild';

const __dirname = path.dirname(new URL(import.meta.url).pathname);

await build({
	bundle: true,
	conditions: ['workerd', 'worker', 'browser'],
	entryPoints: [path.resolve(__dirname, 'src/index.ts')],
	external: ['cloudflare:workers', 'node:*'],
	format: 'esm',
	minify: true,
	outfile: path.resolve(__dirname, 'dist/pds-worker.js'),
	platform: 'browser',
	target: 'es2022',
});

console.log('PDS worker template built successfully.');
