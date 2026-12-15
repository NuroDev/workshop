import { it } from 'vite-plus/test';

import { requireReleaseFiles } from '#/oxlint/rules/require-release-files.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'node_modules/dependency/package.json': '{}',
	'packages/@scope/public/package.json': JSON.stringify({ private: false }),
	'packages/implicit/package.json': '{}',
	'workers/private/package.json': JSON.stringify({ private: true }),
});
const filename = resolveFixture('bump.config.ts');

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-release-files']).toBe('error');
});

ruleTester.run('require-release-files', requireReleaseFiles, {
	invalid: [
		{
			code: "export default defineConfig({ files: ['packages/implicit/package.json'] });",
			errors: [
				{
					data: { path: 'packages/@scope/public/package.json' },
					messageId: 'missingFile',
				},
			],
			filename,
			name: 'a public package that is not listed',
		},
		{
			code: 'export default defineConfig({});',
			errors: [{ messageId: 'missingFile' }, { messageId: 'missingFile' }],
			filename,
			name: 'a config without `files`',
		},
		{
			code: 'export default config;',
			errors: 2,
			filename,
			name: 'a config that the rule cannot read',
		},
		{
			code: "export default defineConfig({ files: ['packages/@scope/public/package.json', 'packages/implicit/package.json', 'workers/private/package.json', 'packages/removed/package.json'] });",
			errors: [
				{
					data: { path: 'workers/private/package.json' },
					messageId: 'staleFile',
				},
				{
					data: { path: 'packages/removed/package.json' },
					messageId: 'staleFile',
				},
			],
			filename,
			name: 'a private package and a package that no longer exists',
		},
	],
	valid: [
		{
			code: "export default defineConfig({ files: ['packages/@scope/public/package.json', 'packages/implicit/package.json'] });",
			filename,
			name: 'each package that is not private',
		},
		{
			code: 'export default defineConfig({ files: [] });',
			filename: resolveFixture('vite.config.ts'),
			name: 'another config file',
		},
	],
});
