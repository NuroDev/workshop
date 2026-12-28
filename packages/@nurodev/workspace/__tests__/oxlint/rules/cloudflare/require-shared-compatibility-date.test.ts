import { requireSharedCompatibilityDate } from '#/oxlint/rules/cloudflare/require-shared-compatibility-date.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const ERRORS = [
	{
		data: {
			module: '@nurodev/workspace/cloudflare',
			name: 'compatibilityDate',
		},
		messageId: 'requireSharedCompatibilityDate',
	},
];

ruleTester.run(
	'cloudflare/require-shared-compatibility-date',
	requireSharedCompatibilityDate,
	{
		invalid: [
			{
				code: dedent /* javascript */ `
					export default defineConfig({
						worker: { compatibilityDate: '2026-10-01', entrypoint },
					});
				`,
				errors: ERRORS,
				filename: 'cloudflare.config.ts',
				name: 'a literal date in a Worker config',
			},
			{
				code: dedent /* javascript */ `
					export default defineConfig({
						plugins: [cloudflareTest({ miniflare: { 'compatibilityDate': '2026-10-01' } })],
					});
				`,
				errors: ERRORS,
				filename: 'vite.config.ts',
				name: 'a literal date in a test config',
			},
			{
				code: dedent /* javascript */ `
					const compatibilityDate = '2026-10-01';
					export default defineConfig({ worker: { compatibilityDate } });
				`,
				errors: ERRORS,
				filename: 'cloudflare.config.ts',
				name: 'a local constant with the shared name',
			},
			{
				code: dedent /* javascript */ `
					import { compatibilityDate } from './dates.ts';
					export default defineConfig({ worker: { compatibilityDate } });
				`,
				errors: ERRORS,
				filename: 'cloudflare.config.ts',
				name: 'a date imported from another module',
			},
			{
				code: dedent /* javascript */ `
					import { other } from '@nurodev/workspace/cloudflare';
					export default defineConfig({ worker: { compatibilityDate: other } });
				`,
				errors: ERRORS,
				filename: 'cloudflare.config.ts',
				name: 'another export of the shared module',
			},
			{
				code: dedent /* javascript */ `
					import { compatibilityDate } from '@nurodev/workspace/cloudflare';
					export default defineConfig((ctx) => ({
						worker: { compatibilityDate: ctx.isPreview ? '2026-12-01' : compatibilityDate },
					}));
				`,
				errors: ERRORS,
				filename: 'cloudflare.config.ts',
				name: 'a different date for a preview',
			},
			{
				code: dedent /* javascript */ `
					import { compatibilityDate } from '@nurodev/workspace/cloudflare';
					export default defineConfig({ worker: { compatibilityDate } });
				`,
				errors: [
					{
						data: {
							module: '@acme/config',
							name: 'compatibilityDate',
						},
						messageId: 'requireSharedCompatibilityDate',
					},
				],
				filename: 'cloudflare.config.ts',
				name: 'the default module when `module` names another',
				options: [
					{
						module: '@acme/config',
					},
				],
			},
		],
		valid: [
			{
				code: dedent /* javascript */ `
					import { compatibilityDate } from '@nurodev/workspace/cloudflare';
					export default defineConfig({ worker: { compatibilityDate, entrypoint } });
				`,
				filename: 'cloudflare.config.ts',
				name: 'the shared date',
			},
			{
				code: dedent /* javascript */ `
					import { compatibilityDate as sharedDate } from '@nurodev/workspace/cloudflare';
					export default defineConfig({ worker: { compatibilityDate: sharedDate } });
				`,
				filename: 'cloudflare.config.ts',
				name: 'the shared date under another name',
			},
			{
				code: dedent /* javascript */ `
					export default defineConfig({
						plugins: [cloudflareTest({ config: true })],
					});
				`,
				filename: 'vite.config.ts',
				name: 'a config that sets no date',
			},
			{
				code: dedent /* javascript */ `
					import { compatibilityDate } from '@acme/config';
					export default defineConfig({ worker: { compatibilityDate } });
				`,
				filename: 'cloudflare.config.ts',
				name: 'the module that `module` names, with the default name',
				options: [
					{
						module: '@acme/config',
					},
				],
			},
			{
				code: dedent /* javascript */ `
					import { COMPAT_DATE } from '@nurodev/workspace/cloudflare';
					export default defineConfig({ worker: { compatibilityDate: COMPAT_DATE } });
				`,
				filename: 'cloudflare.config.ts',
				name: 'the export that `name` names, with the default module',
				options: [
					{
						name: 'COMPAT_DATE',
					},
				],
			},
		],
	},
);
