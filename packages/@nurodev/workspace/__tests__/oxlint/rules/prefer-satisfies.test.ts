import { it } from 'vite-plus/test';

import { preferSatisfies } from '#/oxlint/rules/prefer-satisfies.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is a warning in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/prefer-satisfies']).toBe('warn');
});

ruleTester.run('prefer-satisfies', preferSatisfies, {
	invalid: [
		{
			code: "const config = { name: 'a' } as Config;",
			errors: [
				{
					messageId: 'preferSatisfies',
					suggestions: [
						{
							messageId: 'useSatisfies',
							output: "const config = { name: 'a' } satisfies Config;",
						},
					],
				},
			],
			filename: 'config.ts',
			name: 'an `as` assertion',
		},
		{
			code: "const config = <Config>{ name: 'a' };",
			errors: [
				{
					messageId: 'preferSatisfies',
					suggestions: [
						{
							messageId: 'useSatisfies',
							output: "const config = ({ name: 'a' } satisfies Config);",
						},
					],
				},
			],
			filename: 'config.ts',
			name: 'an angle-bracket assertion',
		},
		{
			code: 'const names = [] as Array<string>;',
			errors: 1,
			filename: 'names.ts',
			name: 'an assertion to a generic type',
		},
		{
			code: "const name = 'a' as string;",
			errors: 1,
			filename: 'name.ts',
			name: 'an assertion to a keyword type',
		},
		{
			code: "call({ name: 'a' } as Config);",
			errors: 1,
			filename: 'call.ts',
			name: 'an assertion in an argument',
		},
		{
			code: "const config = { name: 'a' } as const as Config;",
			errors: [
				{
					messageId: 'preferSatisfies',
					suggestions: [
						{
							messageId: 'useSatisfies',
							output: "const config = { name: 'a' } as const satisfies Config;",
						},
					],
				},
			],
			filename: 'config.ts',
			name: 'an assertion after `as const`',
		},
	],
	valid: [
		{
			code: "const config = { name: 'a' } satisfies Config;",
			filename: 'config.ts',
			name: 'a `satisfies` expression',
		},
		{
			code: "const config: Config = { name: 'a' };",
			filename: 'config.ts',
			name: 'a type annotation',
		},
		{
			code: "const names = ['a', 'b'] as const;",
			filename: 'names.ts',
			name: 'an `as const` assertion',
		},
		{
			code: "const names = <const>['a', 'b'];",
			filename: 'names.ts',
			name: 'an angle-bracket const assertion',
		},
		{
			code: "const names = ['a', 'b'] as const satisfies Array<string>;",
			filename: 'names.ts',
			name: '`as const` followed by `satisfies`',
		},
		{
			code: 'const manifest = JSON.parse(text) as unknown;',
			filename: 'manifest.ts',
			name: 'an assertion to `unknown`',
		},
		{
			code: 'const value = input as any;',
			filename: 'value.ts',
			name: 'an assertion to `any`',
		},
		{
			code: "import * as path from 'node:path';",
			filename: 'path.ts',
			name: 'a namespace import',
		},
	],
});
