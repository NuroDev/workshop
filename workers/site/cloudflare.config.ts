import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		compatibilityDate,
		name: 'site',
		observability: {
			issues: {
				enabled: true,
			},
			logs: {
				enabled: true,
			},
			traces: {
				enabled: true,
			},
		},
	},
});
