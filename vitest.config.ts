import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		projects: [
			'examples/hello-worker',
			'examples/hello-worker/vitest.workerd.config.ts',
			'packages/@discord/listener',
			'packages/@nanoflare/bundle',
			'packages/@nanoflare/cli',
			'packages/@nanoflare/config',
			'packages/@nanoflare/runtime',
			'packages/@nanoflare/vitest',
			'packages/@nanoflare/worker-entry',
			'packages/nanoflare',
			'packages/@vlr-gg/parser',
			'packages/@vlr-gg/vlr-client',
			'packages/@workers/utils',
			'workers/foundation',
			'workers/site',
			'workers/valor',
		],
	},
});
