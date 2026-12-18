import { requireDisableReason } from '#/oxlint/rules/oxlint/require-disable-reason.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('oxlint/require-disable-reason', requireDisableReason, {
	invalid: [
		{
			code: '// oxlint-disable-next-line no-console\nconsole.log(1);',
			errors: [{ messageId: 'requireDisableReason' }],
			filename: 'log.ts',
			name: 'a next-line disable with no reason',
		},
		{
			code: /* javascript */ `console.log(1); // oxlint-disable-line no-console`,
			errors: 1,
			filename: 'log.ts',
			name: 'a same-line disable with no reason',
		},
		{
			code: /* javascript */ `/* oxlint-disable no-console */\nconsole.log(1);`,
			errors: 1,
			filename: 'log.ts',
			name: 'a file-wide disable with no reason',
		},
		{
			code: '// eslint-disable-next-line no-console\nconsole.log(1);',
			errors: 1,
			filename: 'log.ts',
			name: 'an ESLint disable with no reason',
		},
		{
			code: '// oxlint-disable-next-line no-console --\nconsole.log(1);',
			errors: 1,
			filename: 'log.ts',
			name: 'a disable with an empty reason',
		},
		{
			code: '// oxlint-disable-next-line -- The operator has to see this.\nconsole.log(1);',
			errors: [{ messageId: 'requireRuleName' }],
			filename: 'log.ts',
			name: 'a disable that gives a reason and names no rule',
		},
		{
			code: /* javascript */ `/* oxlint-disable */\nconsole.log(1);`,
			errors: [{ column: 2, endColumn: 18, messageId: 'requireRuleName' }],
			filename: 'log.ts',
			name: 'a file-wide disable that names no rule, reported inside the comment so that it cannot hide the report',
		},
	],
	valid: [
		{
			code: '// oxlint-disable-next-line no-console -- The operator has to see this.\nconsole.log(1);',
			filename: 'log.ts',
			name: 'a next-line disable with a reason',
		},
		{
			code: /* javascript */ `/* oxlint-disable no-console -- This is the logger. */\nconsole.log(1);`,
			filename: 'log.ts',
			name: 'a file-wide disable with a reason',
		},
		{
			code: '// oxlint-disable-next-line no-console, no-alert -- The operator has to see this.\nconsole.log(1);',
			filename: 'log.ts',
			name: 'a disable that names two rules and gives a reason',
		},
		{
			code: '// oxlint-disable-next-line nurodev/result/no-throw -- The caller expects it.\nconsole.log(1);',
			filename: 'log.ts',
			name: 'a disable that names a rule in a group',
		},
		{
			code: '// Explains what oxlint-disable does.\n/* oxlint-enable no-console */\n// oxlint-disabled\nconsole.log(1);',
			filename: 'log.ts',
			name: 'comments that are not disable directives',
		},
		{
			code: /* javascript */ `console.log(1);`,
			filename: 'log.ts',
			name: 'a file with no comments',
		},
	],
});
