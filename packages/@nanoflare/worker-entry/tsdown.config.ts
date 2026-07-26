import { workerSource } from '@nanoflare/bundle/plugin';
import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	clean: !watch,
	dts: true,
	entry: {
		index: 'src/index.ts',
	},
	exports: true,
	format: 'esm',
	// Inlines `src/workers/*.worker.ts` as bundled source strings.
	plugins: [workerSource()],
	watch,
}));
