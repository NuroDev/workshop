import { it } from 'vite-plus/test';

import { requirePublishedFiles } from '#/oxlint/rules/require-published-files.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const EXPORTS = {
	'.': './dist/index.mjs',
	'./package.json': './package.json',
	'./tsconfig.json': './tsconfig.base.json',
};
const TSCONFIG = '{ /* Shared */ "files": ["./reset.d.ts"] }';

const resolveFixture = createFixture({
	'complete/package.json': JSON.stringify({
		files: ['dist/', './reset.d.ts', 'tsconfig.base.json'],
		publishConfig: { exports: EXPORTS },
	}),
	'complete/reset.d.ts': '',
	'complete/tsconfig.base.json': TSCONFIG,
	'conditional/config/reset.d.ts': '',
	'conditional/config/tsconfig.json':
		'{ "files": ["./reset.d.ts"], "paths": { "#/*": ["./src/*"] } }',
	'conditional/package.json': JSON.stringify({
		bin: { app: 'bin/app.js' },
		files: ['bin', 'config', 'dist/**', '!dist/**/*.map'],
		publishConfig: {
			exports: {
				'.': { default: './dist/index.mjs', types: './dist/index.d.mts' },
				'./tsconfig.json': './config/tsconfig.json',
			},
		},
	}),
	'incomplete/package.json': JSON.stringify({
		files: ['dis', 'src', 'tsconfig.base.json'],
		publishConfig: { exports: EXPORTS },
	}),
	'incomplete/reset.d.ts': '',
	'incomplete/tsconfig.base.json': TSCONFIG,
	'internal/package.json': JSON.stringify({ exports: { '.': './src/index.ts' } }),
	'pnpm-workspace.yaml': '',
	'private/package.json': JSON.stringify({
		private: true,
		publishConfig: { exports: EXPORTS },
	}),
	'unlisted/package.json': JSON.stringify({
		publishConfig: { exports: { '.': './dist/index.mjs', './data': null } },
	}),
});
const CODE = 'export default defineConfig({});';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-published-files']).toBe('error');
});

ruleTester.run('require-published-files', requirePublishedFiles, {
	invalid: [
		{
			code: CODE,
			errors: [
				{ data: { path: './dist/index.mjs' }, messageId: 'missingFile' },
				{ data: { path: './reset.d.ts' }, messageId: 'missingFile' },
				{ data: { entry: 'dis' }, messageId: 'staleFile' },
				{ data: { entry: 'src' }, messageId: 'staleFile' },
			],
			filename: resolveFixture('incomplete/vite.config.ts'),
			name: 'a missing build, a missing file that a tsconfig needs, and stale entries',
		},
		{
			code: CODE,
			errors: [{ data: { path: './dist/index.mjs' }, messageId: 'missingFile' }],
			filename: resolveFixture('unlisted/vite.config.ts'),
			name: 'a package without `files`',
		},
	],
	valid: [
		...[
			{ name: 'a package that lists every file', path: 'complete' },
			{ name: 'conditions, a command and patterns', path: 'conditional' },
			{ name: 'a private package', path: 'private' },
			{ name: 'a package without `publishConfig.exports`', path: 'internal' },
			{ name: 'a directory without a manifest', path: 'missing' },
		].map(({ name, path }) => ({
			code: CODE,
			filename: resolveFixture(`${path}/vite.config.ts`),
			name,
		})),
		{
			code: CODE,
			filename: resolveFixture('incomplete/src/index.ts'),
			name: 'a file that is not a config',
		},
	],
});
