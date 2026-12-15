import { it } from 'vite-plus/test';

import { requireCatalogVersion } from '#/oxlint/rules/require-catalog-version.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'clean/package.json': '{}',
	'clean/packages/app/package.json': JSON.stringify({
		dependencies: { '@scope/shared': 'workspace:', zod: 'catalog:utils' },
	}),
	'clean/pnpm-workspace.yaml': '',
	'pinned/package.json': JSON.stringify({ devDependencies: { bumpp: '^12.0.0' } }),
	'pinned/packages/app/package.json': JSON.stringify({
		dependencies: { zod: '4.0.0' },
		optionalDependencies: { sharp: 'npm:sharp@1' },
		peerDependencies: { hono: '*', vite: 'catalog:tools' },
	}),
	'pinned/pnpm-workspace.yaml': '',
});
const CODE = 'export default defineConfig({});';
const APP = 'packages/app/package.json';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-catalog-version']).toBe('error');
});

ruleTester.run('require-catalog-version', requireCatalogVersion, {
	invalid: [
		{
			code: CODE,
			errors: [
				{ name: 'zod', path: APP, version: '4.0.0' },
				{ name: 'sharp', path: APP, version: 'npm:sharp@1' },
				{ name: 'hono', path: APP, version: '*' },
				{ name: 'bumpp', path: 'package.json', version: '^12.0.0' },
			].map((data) => ({ data, messageId: 'requireCatalogVersion' })),
			filename: resolveFixture('pinned/vite.config.ts'),
			name: 'versions in a workspace and in the root, in every dependency field',
		},
	],
	valid: [
		{
			code: CODE,
			filename: resolveFixture('clean/vite.config.ts'),
			name: 'versions from a catalog and from the workspace',
		},
		{
			code: CODE,
			filename: resolveFixture('pinned/packages/app/vite.config.ts'),
			name: 'the config of a workspace, which the root config covers',
		},
	],
});
