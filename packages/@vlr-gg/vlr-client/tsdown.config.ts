import { defineConfig } from 'tsdown';

export default defineConfig(({ clean = false, watch }) => ({
	clean,
	dts: true,
	entry: {
		constants: 'src/constants.ts',
		index: 'src/index.ts',
	},
	format: 'esm',
	watch,
}));
