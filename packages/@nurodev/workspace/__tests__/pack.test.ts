import { describe, expectTypeOf, it } from 'vite-plus/test';

import { pack } from '#/vite-plus/index.ts';

describe('pack', () => {
	it('sets the shared defaults', ({ expect }) => {
		expect(pack()).toEqual({
			clean: true,
			dts: true,
			exports: {
				devExports: true,
				enabled: true,
				packageJson: true,
			},
			format: 'esm',
		});
	});

	it('adds the options of the workspace', ({ expect }) => {
		expect(
			pack({
				entry: {
					index: 'src/index.ts',
				},
			}),
		).toEqual({
			...pack(),
			entry: {
				index: 'src/index.ts',
			},
		});
	});

	it('merges the exports options of the workspace into the shared ones', ({
		expect,
	}) => {
		expect(
			pack({
				exports: {
					bin: {
						forge: './src/bin/forge.ts',
					},
				},
			}).exports,
		).toEqual({
			bin: {
				forge: './src/bin/forge.ts',
			},
			devExports: true,
			enabled: true,
			packageJson: true,
		});
	});

	it('rejects the options that every workspace shares', () => {
		type Options = NonNullable<Parameters<typeof pack>[0]>;
		expectTypeOf<Options>().not.toHaveProperty('dts');
		expectTypeOf<Options>().not.toHaveProperty('format');
		expectTypeOf<NonNullable<Options['exports']>>().not.toHaveProperty('packageJson');
	});
});
