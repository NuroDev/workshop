import { it } from 'vite-plus/test';

import { requireBundledVersion } from '#/oxlint/rules/require-bundled-version.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const VITE_PLUS = JSON.stringify({
	dependencies: {
		tsrs: '=7.1.0',
		vite: 'npm:@voidzero-dev/vite-plus-core@8.4.2',
		vitest: '5.1.2',
	},
	peerDependencies: { vitest: '^5.0.0' },
});

const resolveFixture = createFixture({
	'drifted/node_modules/vite-plus/package.json': VITE_PLUS,
	'drifted/pnpm-workspace.yaml': `catalogs:
    old:
        "vitest": 4.0.0

    tools:
        '@vitest/coverage-v8': 5.1.3
        tsrs: ^7.1.0
        vite: npm:@voidzero-dev/vite-plus-core@8.4.1
        vitest: 5.1.2
`,
	'matching/node_modules/vite-plus/package.json': VITE_PLUS,
	'matching/packages/app/package.json': '{}',
	'matching/pnpm-workspace.yaml': `allowBuilds:
    vitest: true
minimumReleaseAgeExclude:
    - vite
catalogs:
    tools:
        '@vitest/coverage-v8': '5.1.2' # Must match Vitest
        tsrs: "7.1.0"
        vite: npm:@voidzero-dev/vite-plus-core@8.4.2
overrides:
    vite@*: 'catalog:tools'
`,
	'uninstalled/pnpm-workspace.yaml': 'catalogs:\n    tools:\n        tsrs: 1.0.0\n',
});
const CODE = 'export default defineConfig({});';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-bundled-version']).toBe('error');
});

ruleTester.run('require-bundled-version', requireBundledVersion, {
	invalid: [
		{
			code: CODE,
			errors: [
				{ expected: '5.1.2', name: '@vitest/coverage-v8', version: '5.1.3' },
				{ expected: '7.1.0', name: 'tsrs', version: '^7.1.0' },
				{
					expected: 'npm:@voidzero-dev/vite-plus-core@8.4.2',
					name: 'vite',
					version: 'npm:@voidzero-dev/vite-plus-core@8.4.1',
				},
				{ expected: '5.1.2', name: 'vitest', version: '4.0.0' },
			].map((data) => ({ data, messageId: 'requireBundledVersion' })),
			filename: resolveFixture('drifted/vite.config.ts'),
			name: 'another version, a range and another alias',
		},
	],
	valid: [
		{
			code: CODE,
			filename: resolveFixture('matching/vite.config.ts'),
			name: 'the versions that Vite+ uses, and a tool that no catalog lists',
		},
		{
			code: CODE,
			filename: resolveFixture('uninstalled/vite.config.ts'),
			name: 'a repository without Vite+ installed',
		},
		{
			code: CODE,
			filename: resolveFixture('drifted/packages/app/vite.config.ts'),
			name: 'the config of a workspace, which the root config covers',
		},
	],
});
