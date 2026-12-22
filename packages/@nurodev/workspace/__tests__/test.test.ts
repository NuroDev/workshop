import { describe, it } from 'vite-plus/test';

import { coverage, test } from '#/vite-plus/index.ts';

describe('test', () => {
	it('sets the shared defaults, and leaves the name to Vitest', ({ expect }) => {
		expect(test()).toEqual({
			coverage,
			include: ['__tests__/**/*.test.ts'],
		});
	});

	it('adds the options of the workspace', ({ expect }) => {
		expect(test({ isolate: false })).toEqual({
			...test(),
			isolate: false,
		});
	});

	it('lets a workspace replace the included files', ({ expect }) => {
		expect(test({ include: ['src/**/*.test.ts'] }).include).toEqual([
			'src/**/*.test.ts',
		]);
	});

	// oxlint-disable-next-line vitest/expect-expect -- The `@ts-expect-error` directives are the assertions. The typecheck fails when one goes unused.
	it('rejects the options that every workspace shares', () => {
		// @ts-expect-error -- The coverage config is the same in every workspace.
		test({ coverage: { provider: 'istanbul' } });
		// @ts-expect-error -- Vitest reads the name from the `package.json`.
		test({ name: 'example' });
	});
});
