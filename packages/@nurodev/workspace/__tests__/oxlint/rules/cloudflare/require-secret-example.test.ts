import { it } from 'vite-plus/test';

import { requireSecretExample } from '#/oxlint/rules/cloudflare/require-secret-example.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'documented/.env.example': '# Set with `cf secrets`\nAUTH_TOKEN=\n\nJWT_SECRET =\n',
	'valued/.env.example': 'AUTH_TOKEN=hunter2=\nJWT_SECRET=\n',
});
const documented = resolveFixture('documented/cloudflare.config.ts');
const undocumented = resolveFixture('undocumented/cloudflare.config.ts');
const valued = resolveFixture('valued/cloudflare.config.ts');

const CONFIG = `export default defineConfig(() => ({ worker: { env: { AUTH_TOKEN: bindings.secret(), HANDLE: bindings.text('nuro.dev'), JWT_SECRET: bindings.secret() } } }));`;

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/require-secret-example']).toBe('error');
});

ruleTester.run('cloudflare/require-secret-example', requireSecretExample, {
	invalid: [
		{
			code: CONFIG,
			errors: [
				{ data: { name: 'AUTH_TOKEN' }, messageId: 'missingExample' },
				{ data: { name: 'JWT_SECRET' }, messageId: 'missingExample' },
			],
			filename: undocumented,
			name: 'a Worker with no `.env.example`',
		},
		{
			code: 'export default defineConfig({ worker: { env: { AUTH_TOKEN: bindings.secret(), JWT_SECRET: bindings.secret(), SIGNING_KEY: bindings.secret() } } });',
			errors: [{ data: { name: 'SIGNING_KEY' }, messageId: 'missingExample' }],
			filename: documented,
			name: 'a secret the example leaves out',
		},
		{
			code: 'export default defineConfig({ worker: { env: { AUTH_TOKEN: bindings.secret() } } });',
			errors: [{ data: { name: 'JWT_SECRET' }, messageId: 'staleExample' }],
			filename: documented,
			name: 'an example line with no secret binding',
		},
		{
			code: "export default defineConfig({ worker: { env: { AUTH_TOKEN: bindings.secret(), JWT_SECRET: bindings.text('public') } } });",
			errors: [{ data: { name: 'JWT_SECRET' }, messageId: 'staleExample' }],
			filename: documented,
			name: 'an example line for a binding that is not a secret',
		},
		{
			code: CONFIG,
			errors: [{ data: { name: 'AUTH_TOKEN' }, messageId: 'valuedExample' }],
			filename: valued,
			name: 'an example that gives a secret a value',
		},
	],
	valid: [
		{
			code: CONFIG,
			filename: documented,
			name: 'an example that lists every secret, with a comment and a blank line',
		},
		{
			code: "export default defineConfig({ worker: { env: { HANDLE: bindings.text('nuro.dev'), [KEY]: bindings.secret(), OTHER: secret(), THIRD: other.secret(), FOURTH: bindings[kind]() } } });",
			filename: undocumented,
			name: 'a Worker with no secrets and no example',
		},
		{
			code: CONFIG,
			filename: resolveFixture('undocumented/src/index.ts'),
			name: 'a file that is not a Cloudflare config',
		},
	],
});
