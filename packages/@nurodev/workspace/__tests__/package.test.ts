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
function resolveFromPackageRoot(relativePath: string): string {
	return fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
}

const publishedTargets = Object.entries(pkg.publishConfig.exports);
const workspaceTargets: Record<string, string> = pkg.exports;
const builtTargets = publishedTargets.filter(([, target]) => DIST_TARGET.test(target));
const staticTargets = publishedTargets.filter(([, target]) => !DIST_TARGET.test(target));

describe('package exports', () => {
	it('exposes the shared tsconfig, the Vite+ presets and the root entry', () => {
		expect(Object.keys(pkg.publishConfig.exports)).toEqual([
			'.',
			'./oxlint/plugin',
			'./package.json',
			'./tsconfig.json',
			'./vite-plus',
		]);
	});

	it('exposes the same subpaths inside the workspace as it publishes', () => {
		expect(Object.keys(pkg.exports)).toEqual(Object.keys(pkg.publishConfig.exports));
	});

	it.each(Object.entries(pkg.exports))(
		'%s resolves without a build inside the workspace',
		(_subpath, target) => {
			expect(target).not.toMatch(DIST_TARGET);
			expect(existsSync(resolveFromPackageRoot(target))).toBe(true);
		},
	);

	it.each(staticTargets)('%s points at a file that exists', (_subpath, target) => {
		expect(existsSync(resolveFromPackageRoot(target))).toBe(true);
	});

	it.each(builtTargets)(
		'%s is built from the source entry the workspace resolves',
		(subpath, target) => {
			const entry = DIST_TARGET.exec(target)?.groups?.['entry'];
			expect([`./src/${entry}.ts`, `./src/${entry}/index.ts`]).toContain(
				workspaceTargets[subpath],
			);
		},
	);

	it('only publishes the build output alongside the static exports', () => {
		expect(pkg.files).toEqual(['dist', 'ts-reset.d.ts', 'tsconfig.base.json']);
	});
});
