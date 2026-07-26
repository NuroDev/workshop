import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	clean: !watch,
	dts: true,
	entry: {
		index: 'src/index.ts',
		plugin: 'src/plugin.ts',
	},
	exports: true,
	format: 'esm',
	watch,
}));
