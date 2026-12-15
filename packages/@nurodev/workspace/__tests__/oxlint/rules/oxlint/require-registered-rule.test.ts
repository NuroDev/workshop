import { it } from 'vite-plus/test';

import { requireRegisteredRule } from '#/oxlint/rules/oxlint/require-registered-rule.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'__tests__/oxlint/rules/group/no-old.test.ts': '',
	'__tests__/oxlint/rules/no-old.test.ts': '',
	'__tests__/oxlint/rules/no-throw.test.ts': '',
	'src/oxlint/rules/group/no-var.ts': '',
	'src/oxlint/rules/no-throw.ts': '',
	'src/oxlint/rules/no-var.ts': '',
	'tested/__tests__/oxlint/rules/group/no-var.test.ts': '',
	'tested/__tests__/oxlint/rules/no-throw.test.ts': '',
	'tested/src/oxlint/rules/group/no-var.ts': '',
	'tested/src/oxlint/rules/no-throw.ts': '',
});

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/oxlint/require-registered-rule']).toBe('error');
});

ruleTester.run('oxlint/require-registered-rule', requireRegisteredRule, {
	invalid: [
		{
			code: "export default definePlugin({ rules: { 'no-throw': noThrow, 'no-with': noWith } });",
			errors: [
				{ data: { name: 'no-var' }, messageId: 'unregisteredRule' },
				{ data: { name: 'group/no-var' }, messageId: 'unregisteredRule' },
				{ data: { name: 'no-with' }, messageId: 'missingSource' },
				{ data: { name: 'no-var' }, messageId: 'missingTest' },
				{ data: { name: 'group/no-var' }, messageId: 'missingTest' },
				{ data: { name: 'no-old' }, messageId: 'staleTest' },
				{ data: { name: 'group/no-old' }, messageId: 'staleTest' },
			],
			filename: resolveFixture('src/oxlint/plugin.ts'),
			name: 'a plugin that does not match the files',
		},
		{
			code: "export const oxlint = { rules: { 'no-var': 'error', 'nurodev/no-throw': 'error', 'nurodev/no-with': 'error' } } satisfies OxlintConfig;",
			errors: [
				{ data: { name: 'no-var' }, messageId: 'unsetRule' },
				{ data: { name: 'group/no-var' }, messageId: 'unsetRule' },
				{ data: { name: 'no-with' }, messageId: 'missingSource' },
			],
			filename: resolveFixture('src/vite-plus/oxlint.ts'),
			name: 'a preset that does not match the files',
		},
		{
			code: "export default definePlugin({ rules: { 'no-throw': noThrow, 'no-var': noVar } });",
			errors: [
				{ data: { name: 'group/no-var' }, messageId: 'unregisteredRule' },
				{ data: { name: 'no-var' }, messageId: 'missingSource' },
			],
			filename: resolveFixture('tested/src/oxlint/plugin.ts'),
			name: 'a rule in a group that is registered without the group',
		},
		{
			code: "import { other } from './other.ts'; export function load() {} export const size = 1;",
			errors: 2,
			filename: resolveFixture('tested/src/vite-plus/oxlint.ts'),
			name: 'a preset that the rule cannot read',
		},
		{
			code: 'export default plugin;',
			errors: 2,
			filename: resolveFixture('tested/src/oxlint/plugin.ts'),
			name: 'a plugin that the rule cannot read',
		},
	],
	valid: [
		{
			code: "export default definePlugin({ rules: { 'group/no-var': noVar, 'no-throw': noThrow } });",
			filename: resolveFixture('tested/src/oxlint/plugin.ts'),
			name: 'a plugin that matches the files',
		},
		{
			code: "export const oxlint = { rules: { curly: 'off', 'nurodev/group/no-var': 'error', 'nurodev/no-throw': ['error', {}] } };",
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
