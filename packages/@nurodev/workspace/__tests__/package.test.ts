import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vite-plus/test';

import pkg from '../package.json' with { type: 'json' };

const DIST_TARGET = /^\.\/dist\/(?<entry>.+)\.mjs$/;

/**
 * Resolves a path relative to the package root into an absolute filesystem path.
 *
 * @param relativePath Path relative to the package root, such as an export target
 * @returns The absolute path on disk
 */
function resolveFromPackageRoot(relativePath: string) {
	return fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
}

const exportTargets = Object.entries(pkg.exports);
const builtTargets = exportTargets.filter(([, target]) => DIST_TARGET.test(target));
const staticTargets = exportTargets.filter(([, target]) => !DIST_TARGET.test(target));

describe('package exports', () => {
	it('exposes the shared tsconfig, the Vite+ presets and the root entry', () => {
		expect(Object.keys(pkg.exports)).toEqual([
			'.',
			'./package.json',
			'./tsconfig.json',
			'./vite-plus',
		]);
	});

	it.each(staticTargets)('%s points at a file that exists', (_subpath, target) => {
		expect(existsSync(resolveFromPackageRoot(target))).toBe(true);
	});

	it.each(builtTargets)(
		'%s is built from a source entry that exists',
		(_subpath, target) => {
			const entry = DIST_TARGET.exec(target)?.groups?.['entry'];
			expect(existsSync(resolveFromPackageRoot(`src/${entry}.ts`))).toBe(true);
		},
	);

	it('only publishes the build output alongside the static exports', () => {
		expect(pkg.files).toEqual(['dist']);
	});
});
