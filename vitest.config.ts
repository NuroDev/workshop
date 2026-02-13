import { resolve } from 'node:path';
import {
	defineWorkersConfig,
	readD1Migrations,
} from '@cloudflare/vitest-pool-workers/config';

export default defineWorkersConfig({
	resolve: {
		alias: {
			'~': resolve(__dirname, 'src'),
		},
	},
	test: {
		name: 'api',
		include: ['__tests__/**/*.test.ts'],
		poolOptions: {
			workers: {
				miniflare: {
					d1Databases: ['DB'],
				},
				wrangler: {
					configPath: './wrangler.jsonc',
				},
			},
		},
	},
});
