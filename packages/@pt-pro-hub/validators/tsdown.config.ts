import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	clean: !watch,
	dts: true,
	entry: {
		client: 'src/client.ts',
		index: 'src/index.ts',
		settings: 'src/settings.ts',
	},
	format: ['esm', 'cjs'],
}));
