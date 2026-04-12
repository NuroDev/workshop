import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	clean: !watch,
	dts: true,
	entry: {
		'control-plane': 'src/control-plane/index.ts',
		enums: 'src/enums.ts',
		index: 'src/index.ts',
		tenant: 'src/tenant/index.ts',
		types: 'src/types.ts',
	},
	format: [
		'esm',
		// Note: CommonJS is required for `drizzle-kit` to import schemas
		'cjs',
	],
}));
