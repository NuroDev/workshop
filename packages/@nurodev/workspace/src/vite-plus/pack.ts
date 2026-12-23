import type { UserConfig } from 'vite-plus';

type PackConfig = Exclude<NonNullable<UserConfig['pack']>, Array<unknown>>;
type ExportsOptions = Extract<NonNullable<PackConfig['exports']>, object>;

/**
 * Configures the package build of a workspace: a clean ESM build with declarations, which
 * writes its `exports` to the `package.json`, pointing at `src` in development.
 *
 * @param options Pack options that only this workspace needs. `exports` merges into the
 *   shared `exports` options
 * @returns The `pack` config
 */
export function pack({
	exports,
	...options
}: Omit<PackConfig, 'clean' | 'dts' | 'exports' | 'format'> & {
	exports?: Omit<ExportsOptions, 'devExports' | 'enabled' | 'packageJson'>;
} = {}): PackConfig {
	return {
		...options,
		clean: true,
		dts: true,
		exports: {
			...exports,
			devExports: true,
			enabled: true,
			packageJson: true,
		},
		format: 'esm',
	};
}
