/**
 * Compiles the `crates/nolan` Rust crate to WASM, runs `wasm-opt -Oz`, and
 * writes the optimized binary to `dist/nolan.wasm`.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..', '..', '..', '..');
const WASM_BUILD_OUTPUT = resolve(
	ROOT,
	'target/wasm32-unknown-unknown/release/nolan.wasm',
);
const DIST_DIR = resolve(import.meta.dirname, '..', 'dist');
const DIST_OUTPUT = resolve(DIST_DIR, 'lib.wasm');

console.log('Compiling crates/nolan → wasm32-unknown-unknown...');
execFileSync(
	'cargo',
	['build', '--target', 'wasm32-unknown-unknown', '--release', '-p', 'nolan'],
	{
		cwd: ROOT,
		stdio: 'inherit',
	},
);

const sizeBeforeOpt = readFileSync(WASM_BUILD_OUTPUT).length;
console.log(`WASM binary (pre-opt): ${sizeBeforeOpt} bytes`);

mkdirSync(DIST_DIR, { recursive: true });

console.log('Optimizing with wasm-opt -Oz...');
execFileSync(
	'wasm-opt',
	[
		'-Oz',
		'--enable-bulk-memory',
		'--enable-nontrapping-float-to-int',
		WASM_BUILD_OUTPUT,
		'-o',
		DIST_OUTPUT,
	],
	{ stdio: 'inherit' },
);

const sizeAfterOpt = readFileSync(DIST_OUTPUT).length;
const reduction = (((sizeBeforeOpt - sizeAfterOpt) / sizeBeforeOpt) * 100).toFixed(1);
console.log(`WASM binary (post-opt): ${sizeAfterOpt} bytes (-${reduction}%)`);
console.log(`Wrote ${DIST_OUTPUT}`);
