import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	clean: !watch,
	dts: true,
	entry: {
		index: 'src/index.ts',
	},
	format: 'esm',
	watch,
}));
