import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { afterAll, it } from 'vite-plus/test';

import { requireSecretExample } from '#/oxlint/rules/cloudflare/require-secret-example.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const FIXTURE_ROOT = pathToFileURL(`${mkdtempSync(`${tmpdir()}/oxlint-plugin-`)}/`);

/**
 * Creates a fixture Worker, with a `.env.example` when one is given.
 *
 * @param name Directory name of the Worker
 * @param example The text of its `.env.example`, or `undefined` for none
 * @returns Absolute path of the Worker's `cloudflare.config.ts`
 */
function createWorker(name: string, example?: string): string {
	const directory = new URL(`${name}/`, FIXTURE_ROOT);
	mkdirSync(directory, { recursive: true });
	if (example !== undefined) {
		writeFileSync(new URL('.env.example', directory), example);
	}

	return fileURLToPath(new URL('cloudflare.config.ts', directory));
}

const documented = createWorker(
	'documented',
	'# Set with `cf secrets`\nAUTH_TOKEN=\n\nJWT_SECRET =\n',
);
const undocumented = createWorker('undocumented');
const valued = createWorker('valued', 'AUTH_TOKEN=hunter2=\nJWT_SECRET=\n');

afterAll(() => {
	rmSync(FIXTURE_ROOT, {
		force: true,
		recursive: true,
	});
});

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
			filename: fileURLToPath(new URL('undocumented/src/index.ts', FIXTURE_ROOT)),
			name: 'a file that is not a Cloudflare config',
		},
	],
});
