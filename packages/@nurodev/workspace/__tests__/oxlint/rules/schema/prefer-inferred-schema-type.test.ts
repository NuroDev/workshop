import { it } from 'vite-plus/test';

import { preferInferredSchemaType } from '#/oxlint/rules/schema/prefer-inferred-schema-type.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/schema/prefer-inferred-schema-type']).toBe('error');
});

ruleTester.run('schema/prefer-inferred-schema-type', preferInferredSchemaType, {
	invalid: [
		{
			code: "import { UserSchema } from '#/schemas/user.ts';\nexport interface User { name: string }",
			errors: [
				{
					data: { name: 'User', schema: 'UserSchema' },
					messageId: 'preferInferredSchemaType',
				},
			],
			filename: 'user.ts',
			name: 'a hand-written type beside the import of its schema',
		},
		{
			code: "import type { UserSchema as AccountSchema } from '#/schemas/user.ts';\ntype Account = { name: string };",
			errors: 1,
			filename: 'user.ts',
			name: 'a hand-written type beside a renamed type import of its schema',
		},
		{
			code: "import { z } from 'zod';\nimport { UserSchema } from '#/schemas/user.ts';\nconst AdminSchema = UserSchema.extend({ role: z.string() });\ntype Admin = { name: string; role: string };",
			errors: 1,
			filename: 'user.ts',
			name: 'a schema built from an imported schema',
		},
		{
			code: "import { z } from 'zod';\nconst UserSchema = z.object({ name: z.string() });\ntype User = { name: string };",
			errors: [
				{
					data: { name: 'User', schema: 'UserSchema' },
					messageId: 'preferInferredSchemaType',
				},
			],
			filename: 'user.ts',
			name: 'a hand-written type alias',
		},
		{
			code: "import { z } from 'zod';\nexport const UserSchema = z.object({ name: z.string() });\nexport interface User { name: string }",
			errors: 1,
			filename: 'user.ts',
			name: 'an exported interface',
		},
		{
			code: "import { z } from 'zod';\ninterface User { name: string }\nconst UserSchema = z.object({ name: z.string() }).strict();",
			errors: 1,
			filename: 'user.ts',
			name: 'a type declared before a chained schema',
		},
		{
			code: "import * as v from 'valibot';\nconst UserSchema = v.object({ name: v.string() });\ntype User = { name: string };",
			errors: 1,
			filename: 'user.ts',
			name: 'a valibot schema from a namespace import',
		},
		{
			code: "import { object, string } from 'valibot';\nconst UserSchema = object({ name: string() });\ntype User = { name: string };",
			errors: 1,
			filename: 'user.ts',
			name: 'a valibot schema from a named import',
		},
		{
			code: "import { z } from 'zod/mini';\nconst UserSchema = z.object({ name: z.string() });\ntype User = { name: string };",
			errors: 1,
			filename: 'user.ts',
			name: 'a schema from a subpath of the library',
		},
		{
			code: "import { z } from 'zod';\nconst UserSchema = z.object({ name: z.string() });\nconst AdminSchema = UserSchema.extend({ role: z.string() });\ntype Admin = { name: string; role: string };",
			errors: 1,
			filename: 'user.ts',
			name: 'a schema built from another schema',
		},
		{
			code: "import { z } from 'zod';\nconst UserSchema = z.object({ name: z.string() });\nconst PostSchema = z.object({ title: z.string() });\ntype User = z.infer<typeof PostSchema>;",
			errors: 1,
			filename: 'user.ts',
			name: 'a type derived from a different schema',
		},
	],
	valid: [
		{
			code: "import type { z } from 'zod';\nimport type { UserSchema } from '#/schemas/user.ts';\nexport type User = z.infer<typeof UserSchema>;",
			filename: 'user.ts',
			name: 'a type inferred from an imported schema',
		},
		{
			code: "import { UserSchema } from '#/schemas/user.ts';\ninterface Options { schema: typeof UserSchema }",
			filename: 'user.ts',
			name: 'a type that no imported schema is named after',
		},
		{
			code: "import { userschema } from '#/schemas/user.ts';\ninterface user { name: string }",
			filename: 'user.ts',
			name: 'an import that only ends in a lowercase `schema`',
		},
		{
			code: "import { z } from 'zod';\nexport const UserSchema = z.object({ name: z.string() });\nexport type User = z.infer<typeof UserSchema>;",
			filename: 'user.ts',
			name: 'a type inferred from a zod schema',
		},
		{
			code: "import { z } from 'zod';\nconst UserSchema = z.object({ name: z.string() });\ntype User = z.output<typeof UserSchema>;\ntype UserInput = z.input<typeof UserSchema>;",
			filename: 'user.ts',
			name: 'the input and output types of a zod schema',
		},
		{
			code: "import * as v from 'valibot';\nconst UserSchema = v.object({ name: v.string() });\ntype User = v.InferOutput<typeof UserSchema>;",
			filename: 'user.ts',
			name: 'a type inferred from a valibot schema',
		},
		{
			code: "import { z } from 'zod';\nconst UserSchema = z.object({ name: z.string() });\ninterface Options { strict: boolean }",
			filename: 'user.ts',
			name: 'a type that no schema is named after',
		},
		{
			code: 'const UserSchema = create({ name: string() });\ntype User = { name: string };',
			filename: 'user.ts',
			name: 'a value that no schema library built',
		},
		{
			code: "import { z } from 'zod';\nconst UserSchema = z;\ntype User = { name: string };",
			filename: 'user.ts',
			name: 'a value that is not a call',
		},
		{
			code: "import { create } from 'other';\nconst UserSchema = create({});\ntype User = { name: string };",
			filename: 'user.ts',
			name: 'a schema-like value from another module',
		},
	],
});
