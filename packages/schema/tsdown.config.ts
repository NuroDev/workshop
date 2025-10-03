import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	dts: true,
	entry: {
		index: './src/index.ts',
	},
	format: 'esm',
	watch,
}));
