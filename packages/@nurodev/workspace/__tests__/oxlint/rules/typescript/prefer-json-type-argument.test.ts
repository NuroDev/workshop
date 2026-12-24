import { preferJsonTypeArgument } from '#/oxlint/rules/typescript/prefer-json-type-argument.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const ERRORS = [
	{
		messageId: 'preferJsonTypeArgument',
	},
];

ruleTester.run('typescript/prefer-json-type-argument', preferJsonTypeArgument, {
	invalid: [
		{
			code: dedent /* typescript */ `
				const catalog: Catalog = await response.json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'an annotated variable',
			output: dedent /* typescript */ `
				const catalog = await response.json<Catalog>();
			`,
		},
		{
			code: dedent /* typescript */ `
				let catalog: Catalog = await response.json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'a `let` declaration',
			output: dedent /* typescript */ `
				let catalog = await response.json<Catalog>();
			`,
		},
		{
			code: dedent /* typescript */ `
				const { packages }: Catalog = await response.json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'an object pattern',
			output: dedent /* typescript */ `
				const { packages } = await response.json<Catalog>();
			`,
		},
		{
			code: dedent /* typescript */ `
				const [first]: Entry[] = await response.json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'an array pattern',
			output: dedent /* typescript */ `
				const [first] = await response.json<Entry[]>();
			`,
		},
		{
			code: dedent /* typescript */ `
				const entries: Record<string, Array<Entry>> = await response.json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'a generic type',
			output: dedent /* typescript */ `
				const entries = await response.json<Record<string, Array<Entry>>>();
			`,
		},
		{
			code: dedent /* typescript */ `
				const catalog: Catalog | null = await response.json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'a union type',
			output: dedent /* typescript */ `
				const catalog = await response.json<Catalog | null>();
			`,
		},
		{
			code: dedent /* typescript */ `
				const body: {
					// The Discord user ID.
					id: string;
					name: string;
				} = await response.json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'a multi-line object type with a comment inside',
			output: dedent /* typescript */ `
				const body = await response.json<{
					// The Discord user ID.
					id: string;
					name: string;
				}>();
			`,
		},
		{
			code: dedent /* typescript */ `
				const catalog: Catalog = await (await fetchCatalog()).json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'a call on an awaited response',
			output: dedent /* typescript */ `
				const catalog = await (await fetchCatalog()).json<Catalog>();
			`,
		},
		{
			code: dedent /* typescript */ `
				const catalog: Catalog /* From DSM. */ = await response.json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'a comment after the annotation',
			output: dedent /* typescript */ `
				const catalog /* From DSM. */ = await response.json<Catalog>();
			`,
		},
		{
			code: dedent /* typescript */ `
				const catalog: /* From DSM. */ Catalog = await response.json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'a comment before the type, which the fix would delete',
			output: null,
		},
		{
			code: dedent /* typescript */ `
				const catalog: (Catalog /* From DSM. */) = await response.json();
			`,
			errors: ERRORS,
			filename: 'example.ts',
			name: 'a comment after a parenthesized type, which the fix would delete',
			output: null,
		},
	],
	valid: [
		{
			code: dedent /* typescript */ `
				const catalog = await response.json<Catalog>();
				const json = await response.json();
			`,
			filename: 'example.ts',
			name: 'no annotation',
		},
		{
			code: dedent /* typescript */ `
				const json: unknown = await response.json();
			`,
			filename: 'example.ts',
			name: 'an `unknown` annotation',
		},
		{
			code: dedent /* typescript */ `
				const catalog: Catalog | undefined = await response?.json();
			`,
			filename: 'example.ts',
			name: 'an optional chain',
		},
		{
			code: dedent /* typescript */ `
				const catalog: Catalog = await response['json']();
				const other: Catalog = await response[json]();
			`,
			filename: 'example.ts',
			name: 'a computed member',
		},
		{
			code: dedent /* typescript */ `
				const catalog: Catalog = await response.json(reviver);
				const response: Response = await Response.json(body);
			`,
			filename: 'example.ts',
			name: 'a call with arguments',
		},
		{
			code: dedent /* typescript */ `
				const catalog: Catalog = await response.json<Catalog>();
			`,
			filename: 'example.ts',
			name: 'a call with a type argument',
		},
		{
			code: dedent /* typescript */ `
				const catalog: Promise<Catalog> = response.json();
				const response: Response = Response.json(body);
			`,
			filename: 'example.ts',
			name: 'a call without `await`',
		},
		{
			code: dedent /* typescript */ `
				const catalog = (await response.json()) as Catalog;
				const other: Catalog = (await response.json()) as Catalog;
			`,
			filename: 'example.ts',
			name: 'an `as` assertion',
		},
		{
			code: dedent /* typescript */ `
				const text: string = await response.text();
				const catalog: Catalog = await json();
				const response: Response = await promise;
				let later: Catalog;
			`,
			filename: 'example.ts',
			name: 'anything but a `json` method call',
		},
	],
});
