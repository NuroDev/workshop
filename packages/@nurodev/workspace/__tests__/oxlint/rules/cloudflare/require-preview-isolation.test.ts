import { it } from 'vite-plus/test';

import { requirePreviewIsolation } from '#/oxlint/rules/cloudflare/require-preview-isolation.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const CONFIG_FILE = '/workers/pds/cloudflare.config.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/require-preview-isolation']).toBe('error');
});

ruleTester.run('cloudflare/require-preview-isolation', requirePreviewIsolation, {
	invalid: [
		{
			code: "export default defineConfig({ worker: { env: { BLOBS: bindings.r2({ name: 'pds-blobs' }) } } });",
			errors: [
				{
					data: { helper: 'r2', option: 'name' },
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'a bucket with a fixed name',
		},
		{
			code: "export default defineConfig({ worker: { env: { DB: bindings.d1({ id: 'abc', name: 'pds' }) } } });",
			errors: [
				{
					data: { helper: 'd1', option: 'id' },
					messageId: 'sharedWithPreviews',
				},
				{
					data: { helper: 'd1', option: 'name' },
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'a database with a fixed id and name',
		},
		{
			code: "export default defineConfig({ worker: { env: { CACHE: bindings.kv({ 'id': `abc` }) } } });",
			errors: [
				{
					data: { helper: 'kv', option: 'id' },
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'a namespace with a fixed id, as a template under a string key',
		},
		{
			code: 'export default defineConfig({ worker: { env: { JOBS: bindings.queue({ name: `${WORKER_NAME}-jobs` }) } } });',
			errors: [
				{
					data: { helper: 'queue', option: 'name' },
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'a queue named from a constant',
		},
		{
			code: "export default defineConfig((ctx) => ({ worker: { env: { INDEX: bindings.vectorize({ name: 'posts' }) } } }));",
			errors: [
				{
					data: { helper: 'vectorize', option: 'name' },
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'an index with a fixed name in a config function',
		},
	],
	valid: [
		{
			code: "export default defineConfig((ctx) => ({ worker: { env: { BLOBS: bindings.r2({ name: ctx.isPreview ? 'pds-preview-blobs' : 'pds-blobs' }) } } }));",
			filename: CONFIG_FILE,
			name: 'a bucket chosen with `ctx.isPreview`',
		},
		{
			code: "export default defineConfig(({ isPreview }) => ({ worker: { env: { JOBS: bindings.queue({ name: `pds-${isPreview ? 'preview-' : ''}jobs` }) } } }));",
			filename: CONFIG_FILE,
			name: 'a template that reads `isPreview`',
		},
		{
			code: 'export default defineConfig({ worker: { env: { BLOBS: bindings.r2(), CACHE: bindings.kv({ dev: { remote: true } }) } } });',
			filename: CONFIG_FILE,
			name: 'a resource with no name or id',
		},
		{
			code: "export default defineConfig({ worker: { env: { ACCOUNT: bindings.durableObject({ exportName: 'AccountDurableObject', worker: 'pds' }), HANDLE: bindings.text('nuro.dev') } } });",
			filename: CONFIG_FILE,
			name: 'a binding that is not a stored resource',
		},
		{
			code: "export default defineConfig({ worker: { env: { BLOBS: other.r2({ name: 'pds-blobs' }), CACHE: bindings['kv']({ id: 'abc' }), JOBS: bindings.queue(options) } } });",
			filename: CONFIG_FILE,
			name: 'a call that is not a readable `bindings` helper',
		},
		{
			code: "export default defineConfig({ worker: { env: { BLOBS: bindings.r2({ name: 'pds-blobs' }) } } });",
			filename: '/workers/pds/src/index.ts',
			name: 'a file that is not a `cloudflare.config.ts`',
		},
	],
});
