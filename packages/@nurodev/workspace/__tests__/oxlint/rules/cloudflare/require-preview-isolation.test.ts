import { requirePreviewIsolation } from '#/oxlint/rules/cloudflare/require-preview-isolation.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const CONFIG_FILE = 'cloudflare.config.ts';

ruleTester.run('cloudflare/require-preview-isolation', requirePreviewIsolation, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							BLOBS: bindings.r2({
								name: 'blobs',
							}),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						helper: 'r2',
						option: 'name',
					},
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'a bucket with a fixed name',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							DB: bindings.d1({
								id: 'abc',
								name: 'main',
							}),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						helper: 'd1',
						option: 'id',
					},
					messageId: 'sharedWithPreviews',
				},
				{
					data: {
						helper: 'd1',
						option: 'name',
					},
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'a database with a fixed id and name',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							CACHE: bindings.kv({
								'id': \`abc\`,
							}),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						helper: 'kv',
						option: 'id',
					},
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'a namespace with a fixed id, as a template under a string key',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							JOBS: bindings.queue({
								name: \`\${WORKER_NAME}-jobs\`,
							}),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						helper: 'queue',
						option: 'name',
					},
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'a queue named from a constant',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig((ctx) => ({
					worker: {
						env: {
							INDEX: bindings.vectorize({
								name: 'posts',
							}),
						},
					},
				}));
			`,
			errors: [
				{
					data: {
						helper: 'vectorize',
						option: 'name',
					},
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'an index with a fixed name in a config function',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							DB: bindings.hyperdrive({
								id: 'abc',
							}),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						helper: 'hyperdrive',
						option: 'id',
					},
					messageId: 'sharedWithPreviews',
				},
			],
			filename: CONFIG_FILE,
			name: 'a database connection with a fixed id',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig((ctx) => ({
					worker: {
						env: {
							BLOBS: bindings.r2({
								name: ctx.isPreview ? 'preview-blobs' : 'blobs',
							}),
						},
					},
				}));
			`,
			filename: CONFIG_FILE,
			name: 'a bucket chosen with `ctx.isPreview`',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig(({ isPreview }) => ({
					worker: {
						env: {
							JOBS: bindings.queue({
								name: \`\${isPreview ? 'preview-' : ''}jobs\`,
							}),
						},
					},
				}));
			`,
			filename: CONFIG_FILE,
			name: 'a template that reads `isPreview`',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							BLOBS: bindings.r2(),
							CACHE: bindings.kv({
								dev: {
									remote: true,
								},
							}),
						},
					},
				});
			`,
			filename: CONFIG_FILE,
			name: 'a resource with no name or id',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							COUNTER: bindings.durableObject({
								exportName: 'Counter',
								worker: 'api',
							}),
							HANDLE: bindings.text('example.com'),
						},
					},
				});
			`,
			filename: CONFIG_FILE,
			name: 'a binding that is not a stored resource',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							BLOBS: other.r2({
								name: 'blobs',
							}),
							CACHE: bindings['kv']({
								id: 'abc',
							}),
							JOBS: bindings.queue(options),
						},
					},
				});
			`,
			filename: CONFIG_FILE,
			name: 'a call that is not a readable `bindings` helper',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							BLOBS: bindings.r2({
								...shared,
								[option]: 'blobs',
								0: 'blobs',
							}),
						},
					},
				});
			`,
			filename: CONFIG_FILE,
			name: 'options under a spread, a computed key, or a number key',
		},
	],
});
