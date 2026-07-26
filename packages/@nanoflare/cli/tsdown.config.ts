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
	// Inlines `@nanoflare/worker-entry` as bundled worker source.
	plugins: [workerSource()],
	watch,
}));
