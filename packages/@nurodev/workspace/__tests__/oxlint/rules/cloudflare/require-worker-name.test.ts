import { requireWorkerName } from '#/oxlint/rules/cloudflare/require-worker-name.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const FILENAME = '/workers/api/cloudflare.config.ts';

ruleTester.run('cloudflare/require-worker-name', requireWorkerName, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: { name: 'apis' },
				});
			`,
			errors: [
				{
					data: {
						folder: 'api',
					},
					messageId: 'requireWorkerName',
				},
			],
			filename: FILENAME,
			name: 'another name',
		},
		{
			code: dedent /* javascript */ `
				const DOMAIN = 'api';
				const WORKER_NAME = 'apis';

				export default defineConfig((ctx) => ({
					worker: { name: WORKER_NAME },
				}));
			`,
			errors: 1,
			filename: FILENAME,
			name: 'a constant with another name',
		},
		{
			code: dedent /* javascript */ `
				import { WORKER_NAME } from '#/names.ts';

				export default defineConfig({
					worker: { name: WORKER_NAME },
				});
			`,
			errors: 1,
			filename: FILENAME,
			name: 'a name from another file',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: { env: { BLOBS: bindings.r2({ name: 'api' }) } },
				});
			`,
			errors: 1,
			filename: FILENAME,
			name: 'only the name of a binding',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: { name: 'api' },
				});
			`,
			filename: FILENAME,
			name: 'the name of the folder',
		},
		{
			code: dedent /* javascript */ `
				const WORKER_NAME = 'api';

				export default defineConfig((ctx) => ({
					worker: { name: WORKER_NAME },
				}));
			`,
			filename: String.raw`C:\workers\api\cloudflare.config.ts`,
			name: 'a constant with the name of the folder, on a Windows path',
		},
		{
			code: dedent /* javascript */ `
				const binding = bindings.worker({ worker: 'other' });
			`,
			filename: FILENAME,
			name: 'a binding to another Worker',
		},
	],
});
