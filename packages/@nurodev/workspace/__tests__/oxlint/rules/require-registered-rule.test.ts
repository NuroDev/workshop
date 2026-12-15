import { it } from 'vite-plus/test';

import { requireRegisteredRule } from '#/oxlint/rules/require-registered-rule.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'__tests__/oxlint/rules/no-old.test.ts': '',
	'__tests__/oxlint/rules/no-throw.test.ts': '',
	'src/oxlint/rules/no-throw.ts': '',
	'src/oxlint/rules/no-var.ts': '',
	'tested/__tests__/oxlint/rules/no-throw.test.ts': '',
	'tested/src/oxlint/rules/no-throw.ts': '',
});

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-registered-rule']).toBe('error');
});

ruleTester.run('require-registered-rule', requireRegisteredRule, {
	invalid: [
		{
			code: "export default definePlugin({ rules: { 'no-throw': noThrow, 'no-with': noWith } });",
			errors: [
				{ data: { name: 'no-var' }, messageId: 'unregisteredRule' },
				{ data: { name: 'no-with' }, messageId: 'missingSource' },
				{ data: { name: 'no-var' }, messageId: 'missingTest' },
				{ data: { name: 'no-old' }, messageId: 'staleTest' },
			],
			filename: resolveFixture('src/oxlint/plugin.ts'),
			name: 'a plugin that does not match the files',
		},
		{
			code: "export const oxlint = { rules: { 'no-var': 'error', 'nurodev/no-throw': 'error', 'nurodev/no-with': 'error' } } satisfies OxlintConfig;",
			errors: [
				{ data: { name: 'no-var' }, messageId: 'unsetRule' },
				{ data: { name: 'no-with' }, messageId: 'missingSource' },
			],
			filename: resolveFixture('src/vite-plus/oxlint.ts'),
			name: 'a preset that does not match the files',
		},
		{
			code: "import { other } from './other.ts'; export function load() {} export const size = 1;",
			errors: 1,
			filename: resolveFixture('tested/src/vite-plus/oxlint.ts'),
			name: 'a preset that the rule cannot read',
		},
		{
			code: 'export default plugin;',
			errors: 1,
			filename: resolveFixture('tested/src/oxlint/plugin.ts'),
			name: 'a plugin that the rule cannot read',
		},
	],
	valid: [
		{
			code: "export default definePlugin({ rules: { 'no-throw': noThrow } });",
			filename: resolveFixture('tested/src/oxlint/plugin.ts'),
			name: 'a plugin that matches the files',
		},
		{
			code: "export const oxlint = { rules: { curly: 'off', 'nurodev/no-throw': ['error', {}] } };",
			filename: resolveFixture('tested/src/vite-plus/oxlint.ts'),
			name: 'a preset that matches the files',
		},
		{
			code: 'export default definePlugin({ rules: {} });',
			filename: resolveFixture('src/plugin.ts'),
			name: 'another file',
		},
	],
});
