import { noPlainSecretBinding } from '#/oxlint/rules/cloudflare/no-plain-secret-binding.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/no-plain-secret-binding', noPlainSecretBinding, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							JWT_SECRET: bindings.text('example'),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'JWT_SECRET',
					},
					messageId: 'noPlainSecretBinding',
				},
			],
			name: 'a secret held as text',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							SIGNING_KEY: bindings.text('example'),
							AUTH_TOKEN: bindings.text('example'),
							PASSWORD_HASH: bindings.text('example'),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'SIGNING_KEY',
					},
					messageId: 'noPlainSecretBinding',
				},
				{
					data: {
						name: 'AUTH_TOKEN',
					},
					messageId: 'noPlainSecretBinding',
				},
				{
					data: {
						name: 'PASSWORD_HASH',
					},
					messageId: 'noPlainSecretBinding',
				},
			],
			name: 'a key, a token and a password',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							API_KEYS: bindings.json(['example']),
							TOKEN: bindings.json({
								value: 'example',
							}),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'TOKEN',
					},
					messageId: 'noPlainSecretBinding',
				},
			],
			name: 'a secret held as JSON, beside a name that only contains `KEY`',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							JWT_SECRET: bindings.secret(),
							SIGNING_KEY: bindings.secret(),
						},
					},
				});
			`,
			name: 'secrets bound as secrets',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							SIGNING_KEY_PUBLIC: bindings.text('example'),
							PUBLIC_API_KEY: bindings.text('example'),
						},
					},
				});
			`,
			name: 'a value whose name says it is public',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							HANDLE: bindings.text('example.com'),
							KEYBOARD: bindings.text('qwerty'),
							TOKENS: bindings.kv(),
						},
					},
				});
			`,
			name: 'names that do not read as a secret',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							['JWT_SECRET']: bindings.text('example'),
							AUTH_TOKEN: other.text('example'),
							SIGNING_KEY: text('example'),
						},
					},
				});
			`,
			name: 'a computed key, and calls that are not a `bindings` helper',
		},
	],
});
