import { preferMatch } from '#/oxlint/rules/result/prefer-match.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('result/prefer-match', preferMatch, {
	invalid: [
		{
			code: dedent /* javascript */ `
				if (result.isOk()) {
					save(result.value);
				} else {
					log(result.error);
				}
			`,
			errors: [
				{
					messageId: 'preferMatch',
				},
			],
			name: 'an `if` and `else` on `isOk()`',
		},
		{
			code: dedent /* javascript */ `
				if (result.isErr()) log(result.error);
				else if (result.value) count++;
			`,
			errors: [
				{
					messageId: 'preferMatch',
				},
			],
			name: 'an `if` and `else if` on `isErr()`',
		},
		{
			code: dedent /* javascript */ `
				if (!result.isOk()) {
					log(result.error);
				} else {
					save(result.value);
				}
			`,
			errors: [
				{
					messageId: 'preferMatch',
				},
			],
			name: 'a negated check',
		},
		{
			code: dedent /* javascript */ `
				const label = result.isOk() ? result.value : 'unknown';
			`,
			errors: [
				{
					messageId: 'preferMatch',
				},
			],
			name: 'a ternary',
		},
		{
			code: dedent /* javascript */ `
				if (result.isOk()) {
					items.forEach((item) => {
						return save(item);
					});
				} else {
					log(result.error);
				}
			`,
			errors: [
				{
					messageId: 'preferMatch',
				},
			],
			name: 'a `return` that only leaves a callback',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const label = result.match({
					err: () => 'unknown',
					ok: (value) => value,
				});
			`,
			name: 'a `match`',
		},
		{
			code: dedent /* javascript */ `
				function load() {
					if (result.isErr()) return null;
					return result.value;
				}
			`,
			name: 'an early return without an `else`',
		},
		{
			code: dedent /* javascript */ `
				if (result.isErr()) log(result.error);
			`,
			name: 'an `if` without an `else`',
		},
		{
			code: dedent /* javascript */ `
				function load() {
					if (result.isOk()) {
						return result.value;
					} else {
						log(result.error);
					}
				}
			`,
			name: 'a branch that returns',
		},
		{
			code: dedent /* javascript */ `
				function load() {
					if (result.isOk()) {
						save(result.value);
					} else {
						throw result.error;
					}
				}
			`,
			name: 'a branch that throws',
		},
		{
			code: dedent /* javascript */ `
				for (const result of results) {
					if (result.isErr()) {
						log(result.error);
					} else {
						if (result.value.done) break;
						save(result.value);
					}
				}
			`,
			name: 'a branch that breaks out of a loop',
		},
		{
			code: dedent /* javascript */ `
				for (const result of results) {
					if (result.isErr()) {
						retry();
						continue;
					} else {
						save(result.value);
					}
				}
			`,
			name: 'a branch that continues a loop',
		},
		{
			code: dedent /* javascript */ `
				if (user.isAdmin()) {
					grant();
				} else {
					deny();
				}
				const label = user.isAdmin() ? 'admin' : 'member';
			`,
			name: 'checks of another method',
		},
	],
});
