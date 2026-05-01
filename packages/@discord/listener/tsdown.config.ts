import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	clean: !watch,
	deps: {
		neverBundle: ['cloudflare:workers'],
	},
	dts: true,
	entry: {
		index: 'src/index.ts',
		listener: 'src/listener.ts',
		websockets: 'src/websockets.ts',
	},
	exports: true,
	format: 'esm',
	watch,
}));
