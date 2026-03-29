import { defineConfig } from 'tsdown';

export default defineConfig({
	clean: true,
	dts: true,
	entry: {
		index: 'src/index.ts',
		'types/index': 'src/types.ts',
	},
	format: 'esm',
});
