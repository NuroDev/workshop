import { describe, it } from 'vite-plus/test';

import pkg from '../package.json' with { type: 'json' };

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

	it('only publishes the build output alongside the static exports', ({ expect }) => {
		expect(pkg.files).toEqual(['dist', 'ts-reset.d.ts', 'tsconfig.base.json']);
	});
});
