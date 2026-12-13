import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, it } from 'vite-plus/test';

import pkg from '../package.json' with { type: 'json' };

const DIST_TARGET = /^\.\/dist\/(?<entry>.+)\.mjs$/u;

/**
 * Resolves a path relative to the package root into an absolute filesystem path.
 *
 * @param relativePath Path relative to the package root, such as an export target
 * @returns The absolute path on disk
 */
function resolveFromPackageRoot(relativePath: string): string {
	return fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
}

interface ExportTarget {
	subpath: string;
	target: string;
}

/**
 * Lists the entries of an `exports` map as named pairs.
 *
 * @param exports The `exports` map of a manifest
 * @returns One entry per subpath
 */
function listExportTargets(exports: Record<string, string>): Array<ExportTarget> {
	return Object.entries(exports).map(([subpath, target]) => ({ subpath, target }));
}

const publishedTargets = listExportTargets(pkg.publishConfig.exports);
const workspaceTargets: Record<string, string> = pkg.exports;
const builtTargets = publishedTargets.filter(({ target }) => DIST_TARGET.test(target));
const staticTargets = publishedTargets.filter(({ target }) => !DIST_TARGET.test(target));

describe('package exports', () => {
	it('exposes the shared tsconfig, the Vite+ presets and the root entry', ({
		expect,
	}) => {
		expect(Object.keys(pkg.publishConfig.exports)).toEqual([
			'.',
			'./oxlint/plugin',
			'./package.json',
			'./tsconfig.json',
			'./vite-plus',
		]);
	});

	it('exposes the same subpaths inside the workspace as it publishes', ({ expect }) => {
		expect(Object.keys(pkg.exports)).toEqual(Object.keys(pkg.publishConfig.exports));
	});

	it.for(listExportTargets(pkg.exports))(
		'$subpath resolves without a build inside the workspace',
		({ target }, { expect }) => {
			expect(target).not.toMatch(DIST_TARGET);
			expect(existsSync(resolveFromPackageRoot(target))).toBe(true);
		},
	);

	it.for(staticTargets)(
		'$subpath points at a file that exists',
		({ target }, { expect }) => {
			expect(existsSync(resolveFromPackageRoot(target))).toBe(true);
		},
	);

	it.for(builtTargets)(
		'$subpath is built from the source entry the workspace resolves',
		({ subpath, target }, { expect }) => {
			const entry = DIST_TARGET.exec(target)?.groups?.['entry'];
			expect([`./src/${entry}.ts`, `./src/${entry}/index.ts`]).toContain(
				workspaceTargets[subpath],
			);
		},
	);

	it('only publishes the build output alongside the static exports', ({ expect }) => {
		expect(pkg.files).toEqual(['dist', 'ts-reset.d.ts', 'tsconfig.base.json']);
	});
});
