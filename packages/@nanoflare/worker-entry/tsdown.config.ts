import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	clean: !watch,
	dts: true,
	entry: {
		binding: 'src/binding.ts',
		index: 'src/index.ts',
	},
	exports: true,
	format: 'esm',
	watch,
}));
