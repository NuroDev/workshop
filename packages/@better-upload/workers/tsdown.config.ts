import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	clean: !watch,
	deps: {
		neverBundle: ['cloudflare:workers', 'react'],
	},
	dts: true,
	entry: {
		client: 'src/client.ts',
		index: 'src/index.ts',
		react: 'src/react.ts',
	},
	exports: true,
	format: 'esm',
	watch,
}));
