import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	clean: !watch,
	deps: {
		neverBundle: ['cloudflare:workers'],
	},
	dts: true,
	entry: {
		client: 'src/client/index.ts',
		'handlers-hono': 'src/handlers/hono.ts',
		index: 'src/index.ts',
	},
	exports: true,
	format: 'esm',
	watch,
}));
