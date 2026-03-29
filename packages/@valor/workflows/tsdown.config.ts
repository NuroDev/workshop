import { defineConfig } from 'tsdown';

export default defineConfig(({ clean = false, watch }) => ({
	clean,
	deps: {
		neverBundle: ['cloudflare:workers'],
	},
	dts: true,
	entry: {
		index: 'src/index.ts',
	},
	format: 'esm',
	watch,
}));
