import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	plugins: [cloudflare()],
	resolve: {
		alias: {
			'~': path.resolve(__dirname, './src'),
		},
	},
});
