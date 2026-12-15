import { it } from 'vite-plus/test';

import { noMismatchedRuleMessages } from '#/oxlint/rules/oxlint/no-mismatched-rule-messages.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

/**
 * Builds the source of a rule that defines two messages.
 *
 * @param report Source of the `messageId` value that the rule reports
 * @returns The source of the rule file
 */
function createRule(report: string): string {
	return `export const rule = defineRule({ create: (context) => ({ Program: (node) => { context.report({ messageId: ${report}, node }); } }), meta: { messages: { missing: 'Add it.', stale: 'Remove it.' } } });`;
}

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/oxlint/no-mismatched-rule-messages']).toBe('error');
});

ruleTester.run('oxlint/no-mismatched-rule-messages', noMismatchedRuleMessages, {
	invalid: [
		{
			code: createRule("'missing'"),
			errors: [{ data: { name: 'stale' }, messageId: 'unusedMessage' }],
			filename: 'rule.ts',
			name: 'a message that no report uses',
		},
		{
			code: createRule("isMissing ? 'missing' : 'stael'"),
			errors: [
				{ data: { name: 'stael' }, messageId: 'unknownMessage' },
				{ data: { name: 'stale' }, messageId: 'unusedMessage' },
			],
			filename: 'rule.ts',
			name: 'a misspelt message in a ternary',
		},
		{
			code: createRule("isMissing ? 'missing' : isStale ? 'stale' : 'other'"),
			errors: [{ data: { name: 'other' }, messageId: 'unknownMessage' }],
			filename: 'rule.ts',
			name: 'an undefined message in a nested ternary',
		},
		{
			code: createRule('getMessageId(node) ?? "other"').replace(
				'node });',
				"node }); context.report({ messageId: 'other', node });",
			),
			errors: [{ data: { name: 'other' }, messageId: 'unknownMessage' }],
			filename: 'rule.ts',
			name: 'an undefined message beside a computed one',
		},
	],
	valid: [
		{
			code: createRule("isMissing ? 'missing' : 'stale'"),
			filename: 'rule.ts',
			name: 'a rule that reports each message',
		},
		{
			code: createRule('getMessageId(node)'),
			filename: 'rule.ts',
			name: 'a message picked at runtime, which may be any of them',
		},
		{
			code: "ruleTester.run('rule', rule, { invalid: [{ code: '', errors: [{ messageId: 'missing' }] }], valid: [] });",
			filename: 'rule.test.ts',
			name: 'a file that defines no rule',
		},
		{
			code: 'export const rule = defineRule({ create: () => ({}), meta: {} });',
			filename: 'rule.ts',
			name: 'a rule with no messages',
		},
		{
			code: 'export const rule = defineRule(options);',
			filename: 'rule.ts',
			name: 'a rule that cannot be read',
		},
	],
});
