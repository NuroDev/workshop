import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		compatibilityDate,
		env: {
			PRESENCE: bindings.worker({
				worker: 'discord-presence',
			}),
		},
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
