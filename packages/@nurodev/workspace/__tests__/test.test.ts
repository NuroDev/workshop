import { describe, it } from 'vite-plus/test';

import { coverage, test } from '#/vite-plus/index.ts';

const PKG = { name: '@workers/example' };

describe('test', () => {
	it('names the project after the package, with the shared defaults', ({ expect }) => {
		expect(test(PKG)).toEqual({
			coverage,
			include: ['__tests__/**/*.test.ts'],
			name: '@workers/example',
		});
	});

	it('adds the options of the workspace', ({ expect }) => {
		expect(test(PKG, { isolate: false })).toEqual({
			...test(PKG),
			isolate: false,
		});
	});

	it('lets a workspace replace the included files', ({ expect }) => {
		expect(test(PKG, { include: ['src/**/*.test.ts'] }).include).toEqual([
			'src/**/*.test.ts',
		]);
	});

	// oxlint-disable-next-line vitest/expect-expect -- The `@ts-expect-error` directives are the assertions. The typecheck fails when one goes unused.
	it('rejects the options that every workspace shares', () => {
		// @ts-expect-error -- The coverage config is the same in every workspace.
		test(PKG, { coverage: { provider: 'istanbul' } });
		// @ts-expect-error -- The name comes from the package.
		test(PKG, { name: 'example' });
	});
});
