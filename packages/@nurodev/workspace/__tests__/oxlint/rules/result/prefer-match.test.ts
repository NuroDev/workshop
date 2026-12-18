import { preferMatch } from '#/oxlint/rules/result/prefer-match.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('result/prefer-match', preferMatch, {
	invalid: [
		{
			code: /* javascript */ `if (result.isOk()) { save(result.value); } else { log(result.error); }`,
			errors: [{ messageId: 'preferMatch' }],
			name: 'an `if` and `else` on `isOk()`',
		},
		{
			code: /* javascript */ `if (result.isErr()) log(result.error); else if (result.value) count++;`,
			errors: [{ messageId: 'preferMatch' }],
			name: 'an `if` and `else if` on `isErr()`',
		},
		{
			code: /* javascript */ `if (!result.isOk()) { log(result.error); } else { save(result.value); }`,
			errors: [{ messageId: 'preferMatch' }],
			name: 'a negated check',
		},
		{
			code: /* javascript */ `const label = result.isOk() ? result.value : 'unknown';`,
			errors: [{ messageId: 'preferMatch' }],
			name: 'a ternary',
		},
		{
			code: /* javascript */ `if (result.isOk()) { items.forEach((item) => { return save(item); }); } else { log(result.error); }`,
			errors: [{ messageId: 'preferMatch' }],
			name: 'a `return` that only leaves a callback',
		},
	],
	valid: [
		{
			code: /* javascript */ `const label = result.match({ err: () => 'unknown', ok: (value) => value });`,
			name: 'a `match`',
		},
		{
			code: /* javascript */ `function load() { if (result.isErr()) return null; return result.value; }`,
			name: 'an early return without an `else`',
		},
		{
			code: /* javascript */ `if (result.isErr()) log(result.error);`,
			name: 'an `if` without an `else`',
		},
		{
			code: /* javascript */ `function load() { if (result.isOk()) { return result.value; } else { log(result.error); } }`,
			name: 'a branch that returns',
		},
		{
			code: /* javascript */ `function load() { if (result.isOk()) { save(result.value); } else { throw result.error; } }`,
			name: 'a branch that throws',
		},
		{
			code: /* javascript */ `for (const result of results) { if (result.isErr()) { log(result.error); } else { if (result.value.done) break; save(result.value); } }`,
			name: 'a branch that breaks out of a loop',
		},
		{
			code: /* javascript */ `for (const result of results) { if (result.isErr()) { retry(); continue; } else { save(result.value); } }`,
			name: 'a branch that continues a loop',
		},
		{
			code: /* javascript */ `if (user.isAdmin()) { grant(); } else { deny(); }\nconst label = user.isAdmin() ? 'admin' : 'member';`,
			name: 'checks of another method',
		},
	],
});
