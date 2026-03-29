import { defineConfig } from 'tsdown';

export default defineConfig({
	clean: true,
	dts: true,
	entry: {
		enums: 'src/enums.ts',
		index: 'src/index.ts',
		schema: 'src/schema/index.ts',
		types: 'src/types.ts',
	},
	format: [
		'esm',
		// Note: CommonJS is required for `drizzle-kit` to import schemas
		'cjs',
	],
});
