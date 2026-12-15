import { it } from 'vite-plus/test';

import { requirePinnedBinding } from '#/oxlint/rules/cloudflare/require-pinned-binding.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const OPTIONS = [{ bindings: { DATA_LOCATION: 'eu' } }];

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/require-pinned-binding']).toBe('error');
});

ruleTester.run('cloudflare/require-pinned-binding', requirePinnedBinding, {
	invalid: [
		{
			code: "export default defineConfig({ worker: { env: { DATA_LOCATION: bindings.text('us') } } });",
			errors: [
				{
					data: { name: 'DATA_LOCATION', text: 'eu' },
					messageId: 'movedBinding',
				},
			],
			filename: 'cloudflare.config.ts',
			name: 'a pinned binding with another text',
			options: OPTIONS,
		},
		{
			code: "export default defineConfig((ctx) => ({ worker: { env: { DATA_LOCATION: bindings.text(ctx.isPreview ? 'us' : 'eu') } } }));",
			errors: [{ messageId: 'movedBinding' }],
			filename: 'cloudflare.config.ts',
			name: 'a pinned binding whose text is computed',
			options: OPTIONS,
		},
		{
			code: "export default defineConfig({ worker: { env: { DATA_LOCATION: bindings.secret('eu') } } });",
			errors: [{ messageId: 'movedBinding' }],
			filename: 'cloudflare.config.ts',
			name: 'a pinned binding of another kind',
			options: OPTIONS,
		},
		{
			code: "// DATA_LOCATION: bindings.text('eu')\nexport default defineConfig({ worker: { env: { DID: bindings.text('did:plc:abc') } } });",
			errors: [
				{
					data: { name: 'DATA_LOCATION', text: 'eu' },
					messageId: 'missingBinding',
				},
			],
			filename: 'cloudflare.config.ts',
			name: 'a pinned binding that only a comment holds',
			options: OPTIONS,
		},
		{
			code: "export default defineConfig({ worker: { env: { ['DATA_LOCATION']: bindings.text('eu') } } });",
			errors: [{ messageId: 'missingBinding' }],
			filename: 'cloudflare.config.ts',
			name: 'a pinned binding under a computed key',
			options: OPTIONS,
		},
	],
	valid: [
		{
			code: "export default defineConfig({ worker: { env: { DATA_LOCATION: bindings.text('eu'), DID: bindings.text('did:plc:abc') } } });",
			filename: 'cloudflare.config.ts',
			name: 'a pinned binding with its text',
			options: OPTIONS,
		},
		{
			code: "export default defineConfig({ worker: { env: { DATA_LOCATION: bindings.text('us') } } });",
			filename: 'cloudflare.config.ts',
			name: 'a config that the lint config pins nothing for',
		},
		{
			code: "export const env = { DATA_LOCATION: bindings.text('us') };",
			filename: 'bindings.ts',
			name: 'a file that is not a `cloudflare.config.ts`',
			options: OPTIONS,
		},
	],
});
