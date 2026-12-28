import { requireObservability } from '#/oxlint/rules/cloudflare/require-observability.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/require-observability', requireObservability, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: { entrypoint, name: 'api' },
				});
			`,
			errors: [
				{
					data: {
						setting: 'observability',
					},
					messageId: 'requireObservability',
				},
			],
			filename: 'cloudflare.config.ts',
			name: 'no observability',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig((ctx) => ({
					worker: {
						name: 'api',
						observability: {
							enabled: true,
							issues: { enabled: true },
							logs: { enabled: true },
						},
					},
				}));
			`,
			errors: [
				{
					data: {
						setting: 'observability.traces',
					},
					messageId: 'requireObservability',
				},
			],
			filename: 'cloudflare.config.ts',
			name: 'traces missing',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						observability: {
							issues: { enabled: false },
							logs: { headSamplingRate: 0.1 },
							traces: {},
						},
					},
				});
			`,
			errors: [
				{
					data: {
						setting: 'observability.issues',
					},
					messageId: 'requireObservability',
				},
				{
					data: {
						setting: 'observability.logs',
					},
					messageId: 'requireObservability',
				},
				{
					data: {
						setting: 'observability.traces',
					},
					messageId: 'requireObservability',
				},
			],
			filename: 'cloudflare.config.ts',
			name: 'settings turned off or without `enabled`',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						observability: {
							issues: { enabled: true },
							logs: { enabled: true },
							traces: { enabled: true, headSamplingRate: 0.05 },
						},
					},
				});
			`,
			filename: 'cloudflare.config.ts',
			name: 'logs, traces and issues enabled',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						observability: {
							enabled: true,
							issues: { enabled: true },
							traces: { enabled: true },
						},
					},
				});
			`,
			filename: 'cloudflare.config.ts',
			name: 'logs enabled through the shorthand',
		},
		{
			code: dedent /* javascript */ `
				const a = { worker: { ...base } };
				const b = { worker: { observability } };
				const c = { worker: { observability: { ...shared } } };
				const d = { worker: { observability: { issues, logs: { ...on }, traces: { enabled: true } } } };
				const e = { worker: config };
				const f = { ['worker']: {} };
				const g = { workers: {} };
			`,
			filename: 'cloudflare.config.ts',
			name: 'settings the file cannot read, and other keys',
		},
	],
});
