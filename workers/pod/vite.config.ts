import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import agents from 'agents/vite';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	plugins: [
		cloudflare({
			viteEnvironment: {
				name: 'ssr',
			},
		}),
		// Babel-transforms TC39 stage-3 decorators (e.g. `@callable()` from
		// `agents`) until rolldown/oxc supports them natively (oxc#9170).
		// Must run before the cloudflare worker bundling step doesn't matter for
		// position — Vite resolves the babel transform per-file.
		agents(),
		tanstackRouter({
			generatedRouteTree: 'src/client/route-tree.gen.ts',
			routesDirectory: 'src/client/routes',
			target: 'react',
		}),
		react(),
		tailwindcss(),
	],
	resolve: {
		alias: {
			'~': path.resolve(__dirname, './src'),
		},
	},
});
