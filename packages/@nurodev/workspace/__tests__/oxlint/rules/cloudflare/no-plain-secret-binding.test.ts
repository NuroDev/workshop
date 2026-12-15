import { it } from 'vite-plus/test';

import { noPlainSecretBinding } from '#/oxlint/rules/cloudflare/no-plain-secret-binding.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const CONFIG_FILE = '/workers/pds/cloudflare.config.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/no-plain-secret-binding']).toBe('error');
});

ruleTester.run('cloudflare/no-plain-secret-binding', noPlainSecretBinding, {
	invalid: [
		{
			code: "export default defineConfig({ worker: { env: { JWT_SECRET: bindings.text('hunter2') } } });",
			errors: [{ data: { name: 'JWT_SECRET' }, messageId: 'noPlainSecretBinding' }],
			filename: CONFIG_FILE,
			name: 'a secret held as text',
		},
		{
			code: "export default defineConfig({ worker: { env: { SIGNING_KEY: bindings.text('abc'), AUTH_TOKEN: bindings.text('abc'), PASSWORD_HASH: bindings.text('abc') } } });",
			errors: 3,
			filename: CONFIG_FILE,
			name: 'a key, a token and a password',
		},
		{
			code: "export default defineConfig({ worker: { env: { API_KEYS: bindings.json(['abc']), TOKEN: bindings.json({ value: 'abc' }) } } });",
			errors: [{ data: { name: 'TOKEN' }, messageId: 'noPlainSecretBinding' }],
			filename: CONFIG_FILE,
			name: 'a secret held as JSON, beside a name that only contains `KEY`',
		},
	],
	valid: [
		{
			code: 'export default defineConfig({ worker: { env: { JWT_SECRET: bindings.secret(), SIGNING_KEY: bindings.secret() } } });',
			filename: CONFIG_FILE,
			name: 'secrets bound as secrets',
		},
		{
			code: "export default defineConfig({ worker: { env: { SIGNING_KEY_PUBLIC: bindings.text('zQ3sh'), PUBLIC_API_KEY: bindings.text('pk_1') } } });",
			filename: CONFIG_FILE,
			name: 'a value whose name says it is public',
		},
		{
			code: "export default defineConfig({ worker: { env: { HANDLE: bindings.text('nuro.dev'), KEYBOARD: bindings.text('qwerty'), TOKENS: bindings.kv() } } });",
			filename: CONFIG_FILE,
			name: 'names that do not read as a secret',
		},
		{
			code: "export default defineConfig({ worker: { env: { ['JWT_SECRET']: bindings.text('abc'), AUTH_TOKEN: other.text('abc'), SIGNING_KEY: text('abc') } } });",
			filename: CONFIG_FILE,
			name: 'a computed key, and calls that are not a `bindings` helper',
		},
		{
			code: "const env = { JWT_SECRET: bindings.text('hunter2') };",
			filename: '/workers/pds/src/index.ts',
			name: 'a file that is not a `cloudflare.config.ts`',
		},
	],
});
