import { defineConfig } from 'tsdown';

export default defineConfig({
	clean: true,
	dts: true,
	entry: {
		index: 'src/index.ts',
		enums: 'src/enums.ts',
		schema: 'src/schema/index.ts',
		types: 'src/types.ts',
	},
	format: ['esm', 'cjs'],
});
