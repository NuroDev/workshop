import { avoidReturningUndefined } from '#/oxlint/rules/avoid-returning-undefined.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('avoid-returning-undefined', avoidReturningUndefined, {
	invalid: [
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					if (!id) return undefined;
					return load(id);
				}
			`,
			errors: [
				{
					messageId: 'avoidReturningUndefined',
				},
			],
			filename: 'user.ts',
			name: 'an early return of `undefined`',
			output: dedent /* javascript */ `
				function getUser(id) {
					if (!id) return;
					return load(id);
				}
			`,
		},
		{
			code: dedent /* javascript */ `
				const getUser = (id) => {
					return undefined;
				};
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a return of `undefined` in an arrow function',
			output: dedent /* javascript */ `
				const getUser = (id) => {
					return;
				};
			`,
		},
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					if (!id) return undefined
					return load(id)
				}
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a return of `undefined` with no semicolon',
			output: dedent /* javascript */ `
				function getUser(id) {
					if (!id) return;
					return load(id)
				}
			`,
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					if (!id) return;
					return load(id);
				}
			`,
			filename: 'user.ts',
			name: 'a bare return',
		},
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					return id ? load(id) : undefined;
				}
			`,
			filename: 'user.ts',
			name: 'a conditional that may be `undefined`',
		},
		{
			code: dedent /* javascript */ `
				const getUser = () => undefined;
				const user = undefined;
				call(undefined);
			`,
			filename: 'user.ts',
			name: '`undefined` that no `return` statement holds',
		},
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					return null;
				}
			`,
			filename: 'user.ts',
			name: 'a return of `null`',
		},
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					return undefined.name;
				}
			`,
			filename: 'user.ts',
			name: 'a return of a member of `undefined`',
		},
	],
});
