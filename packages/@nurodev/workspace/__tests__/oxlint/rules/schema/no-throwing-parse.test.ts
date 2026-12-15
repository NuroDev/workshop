import { it } from 'vite-plus/test';

import { noThrowingParse } from '#/oxlint/rules/schema/no-throwing-parse.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/schema/no-throwing-parse']).toBe('error');
});

it('is off in tests', ({ expect }) => {
	expect(oxlint.overrides).toContainEqual(
		expect.objectContaining({
			files: ['**/__tests__/**'],
			rules: expect.objectContaining({ 'nurodev/schema/no-throwing-parse': 'off' }),
		}),
	);
});

ruleTester.run('schema/no-throwing-parse', noThrowingParse, {
	invalid: [
		{
			code: 'const user = UserSchema.parse(input);',
			errors: [
				{
					data: { method: 'parse', safeMethod: 'safeParse' },
					messageId: 'noThrowingParse',
				},
			],
			filename: 'user.ts',
			name: 'a throwing parse',
		},
		{
			code: 'const user = await UserSchema.parseAsync(input);',
			errors: [
				{
					data: { method: 'parseAsync', safeMethod: 'safeParseAsync' },
					messageId: 'noThrowingParse',
				},
			],
			filename: 'user.ts',
			name: 'a throwing async parse',
		},
		{
			code: 'const user = JsonStringSchema.pipe(UserSchema).parse(raw);',
			errors: 1,
			filename: 'user.ts',
			name: 'a parse at the end of a schema chain',
		},
		{
			code: 'const user = ActivitySchema.Spotify.parse(raw);',
			errors: 1,
			filename: 'user.ts',
			name: 'a parse of a schema that is a member of another',
		},
		{
			code: 'const body = await fetchBody(url, async (response) => UserSchema.parse(await response.json()));',
			errors: 1,
			filename: 'user.ts',
			name: 'a parse in the callback of another function',
		},
		{
			code: 'const user = Result.tryPromise({ catch: (cause) => UserSchema.parse(cause), try: load });',
			errors: 1,
			filename: 'user.ts',
			name: 'a parse in the `catch` handler of a `Result.tryPromise`',
		},
		{
			code: 'const user = Result.map(() => UserSchema.parse(input));',
			errors: 1,
			filename: 'user.ts',
			name: 'a parse in the callback of another `Result` method',
		},
		{
			code: 'const user = Other.try(() => UserSchema.parse(input));',
			errors: 1,
			filename: 'user.ts',
			name: 'a parse in the `try` of another object',
		},
		{
			code: 'const user = attempt(() => UserSchema.parse(input));',
			errors: 1,
			filename: 'user.ts',
			name: 'a parse in the callback of a plain function',
		},
		{
			code: 'const user = Result[method](() => UserSchema.parse(input));',
			errors: 1,
			filename: 'user.ts',
			name: 'a parse in the callback of a computed `Result` method',
		},
		{
			code: 'const handlers = { try: () => UserSchema.parse(input) };',
			errors: 1,
			filename: 'user.ts',
			name: 'a parse in a `try` property that no `Result` call takes',
		},
		{
			code: "const user = Result.tryPromise({ ['try']: () => UserSchema.parse(input) });",
			errors: 1,
			filename: 'user.ts',
			name: 'a parse under a string key',
		},
		{
			code: 'const value = JSON.parse(text);',
			errors: [{ messageId: 'noThrowingJsonParse' }],
			filename: 'user.ts',
			name: 'a `JSON.parse`',
		},
		{
			code: "import { z } from 'zod'; const user = z.object({ id: z.string() }).parse(input);",
			errors: [
				{
					data: { method: 'parse', safeMethod: 'safeParse' },
					messageId: 'noThrowingParse',
				},
			],
			filename: 'user.ts',
			name: 'a parse of a schema that has no name',
		},
		{
			code: "import * as v from 'valibot'; const user = await v.parseAsync(User, input);",
			errors: 1,
			filename: 'user.ts',
			name: 'the `parseAsync` function of Valibot',
		},
	],
	valid: [
		{
			code: 'const user = UserSchema.safeParse(input);',
			filename: 'user.ts',
			name: 'a safe parse',
		},
		{
			code: 'const user = Result.try(() => UserSchema.parse(input));',
			filename: 'user.ts',
			name: 'a parse in a `Result.try` callback',
		},
		{
			code: 'const user = await Result.tryPromise(async function () { return UserSchema.parseAsync(input); });',
			filename: 'user.ts',
			name: 'a parse in a `Result.tryPromise` function expression',
		},
		{
			code: 'const user = await Result.tryPromise({ catch: (cause) => cause, try: async () => UserSchema.parseAsync(input) });',
			filename: 'user.ts',
			name: 'a parse in the `try` option of a `Result.tryPromise`',
		},
		{
			code: 'const users = Result.try(() => inputs.map((input) => UserSchema.parse(input)));',
			filename: 'user.ts',
			name: 'a parse nested inside a `Result.try` callback',
		},
		{
			code: "import { z } from 'other'; const date = Date.parse(text); const url = parse(text); const value = z.parse(text);",
			filename: 'user.ts',
			name: 'a parse that does not belong to a schema',
		},
		{
			code: "import { z } from 'zod'; const value = Result.try(() => JSON.parse(text)); const user = z.object({}).safeParse(input); const text = JSON.stringify(user);",
			filename: 'user.ts',
			name: 'a `JSON.parse` in a `Result.try` callback, and a safe parse of a schema that has no name',
		},
		{
			code: "await step.do('load', async () => UserSchema.parse(JSON.parse(await readText())));",
			filename: 'order.ts',
			name: 'a parse in a Workflow step, which a throw fails',
		},
		{
			code: 'const parse = UserSchema[method](input); const parsed = schemas[0].parse(input);',
			filename: 'user.ts',
			name: 'a computed method and a schema with no name',
		},
		{
			code: 'const shape = UserSchema.shape; const partial = UserSchema.partial();',
			filename: 'user.ts',
			name: 'another member of a schema',
		},
	],
});
