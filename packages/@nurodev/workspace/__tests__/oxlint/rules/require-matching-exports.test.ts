import { it } from 'vite-plus/test';

import { requireMatchingExports } from '#/oxlint/rules/require-matching-exports.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const SOURCES = {
	'.': './src/index.ts',
	'./oxlint/plugin': './src/oxlint/plugin.ts',
	'./package.json': './package.json',
};
const BUILT = {
	'.': './dist/index.mjs',
	'./oxlint/plugin': './dist/oxlint/plugin.mjs',
	'./package.json': './package.json',
};

const resolveFixture = createFixture({
	'drifted/package.json': JSON.stringify({
		exports: {
			'.': './src/main.ts',
			'./package.json': './package.json',
			'./styles.css': './missing.css',
		},
		publishConfig: {
			exports: { '.': './dist/index.mjs', './old': './dist/old.mjs' },
		},
	}),
	'matching/package.json': JSON.stringify({
		exports: SOURCES,
		publishConfig: { exports: BUILT },
	}),
	'package.json': '{}',
	'pnpm-workspace.yaml': '',
	'private/package.json': JSON.stringify({ exports: SOURCES, private: true }),
	'unpublished/package.json': JSON.stringify({ exports: { '.': './src/index.ts' } }),
});
const CODE =
	"export default defineConfig({ pack: { entry: { index: 'src/index.ts', 'oxlint/plugin': 'src/oxlint/plugin.ts' } } });";
const INDEX_CODE =
	"export default defineConfig({ pack: { entry: { index: 'src/index.ts' } } });";

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-matching-exports']).toBe('error');
});

ruleTester.run('require-matching-exports', requireMatchingExports, {
	invalid: [
		{
			code: INDEX_CODE,
			errors: [
				...[
					{ field: 'exports', subpath: './package.json' },
					{ field: 'exports', subpath: './styles.css' },
					{ field: 'publishConfig.exports', subpath: './old' },
				].map((data) => ({ data, messageId: 'staleExport' })),
				{
					data: { field: 'exports', subpath: '.', target: './src/index.ts' },
					messageId: 'wrongTarget',
				},
			],
			filename: resolveFixture('drifted/vite.config.ts'),
			name: 'a wrong source, a file in one map, a missing file and a removed entry',
		},
		{
			code: "export default defineConfig({ pack: { entry: { index: 'src/index.ts', 'oxlint/plugin': 'src/oxlint/plugin.ts', queues: 'src/queues.ts' } } });",
			errors: [
				{
					data: {
						field: 'exports',
						subpath: './queues',
						target: './src/queues.ts',
					},
					messageId: 'wrongTarget',
				},
				{
					data: {
						field: 'publishConfig.exports',
						subpath: './queues',
						target: './dist/queues.mjs',
					},
					messageId: 'wrongTarget',
				},
			],
			filename: resolveFixture('matching/vite.config.ts'),
			name: 'a new entry that neither map exports',
		},
		{
			code: INDEX_CODE,
			errors: 1,
			filename: resolveFixture('unpublished/vite.config.ts'),
			name: 'a public package without `publishConfig.exports`',
		},
	],
	valid: [
		{
			code: CODE,
			filename: resolveFixture('matching/vite.config.ts'),
			name: 'maps that match the entries, with a file that both maps export',
		},
		{
			code: CODE,
			filename: resolveFixture('private/vite.config.ts'),
			name: 'a private package, which publishes nothing',
		},
		{
			code: 'export default defineConfig({ plugins: [] });',
			filename: resolveFixture('drifted/vite.config.ts'),
			name: 'a workspace that packs nothing',
		},
		{
			code: CODE,
			filename: resolveFixture('missing/vite.config.ts'),
			name: 'a directory without a manifest',
		},
		{
			code: CODE,
			filename: resolveFixture('vite.config.ts'),
			name: 'the root config',
		},
	],
});
