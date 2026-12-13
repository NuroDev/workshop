import { it } from 'vite-plus/test';

import { noSchemaSuffix } from '#/oxlint/rules/no-schema-suffix.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/no-schema-suffix']).toBe('error');
});

ruleTester.run('no-schema-suffix', noSchemaSuffix, {
	invalid: [
		{
			code: "import { z } from 'zod';\nconst UserSchema = z.object({ name: z.string() });",
			errors: [{ data: { name: 'UserSchema' }, messageId: 'noSchemaSuffix' }],
			filename: 'user.ts',
			name: 'a PascalCase name with a `Schema` suffix',
		},
		{
			code: "import { z } from 'zod';\nexport const userSchema = z.object({ name: z.string() });",
			errors: 1,
			filename: 'user.ts',
			name: 'a camelCase name with a `Schema` suffix',
		},
		{
			code: "import { z } from 'zod';\nconst USER_SCHEMA = z.object({ name: z.string() });",
			errors: 1,
			filename: 'user.ts',
			name: 'a constant-case name with a `SCHEMA` suffix',
		},
		{
			code: "import * as v from 'valibot';\nconst UserSchema = v.object({ name: v.string() });",
			errors: 1,
			filename: 'user.ts',
			name: 'a valibot schema from a namespace import',
		},
		{
			code: "import { object, string } from 'valibot';\nconst UserSchema = object({ name: string() });",
			errors: 1,
			filename: 'user.ts',
			name: 'a valibot schema from a named import',
		},
		{
			code: "import { z } from 'zod';\nconst User = z.object({ name: z.string() });\nconst AdminSchema = User.extend({ role: z.string() });",
			errors: 1,
			filename: 'user.ts',
			name: 'a schema built from another schema',
		},
		{
			code: "import { z } from 'zod';\nfunction createUser() { const inputSchema = z.object({ name: z.string() }); return inputSchema; }",
			errors: 1,
			filename: 'user.ts',
			name: 'a schema inside a function',
		},
	],
	valid: [
		{
			code: "import { z } from 'zod';\nexport const User = z.object({ name: z.string() });\nexport type User = z.infer<typeof User>;",
			filename: 'user.ts',
			name: 'a schema that shares its name with its type',
		},
		{
			code: "import { z } from 'zod';\nconst Schema = z.object({ name: z.string() });",
			filename: 'user.ts',
			name: 'a schema named `Schema`',
		},
		{
			code: "import { z } from 'zod';\nconst User = z.object({ name: z.string() });\nconst user = User.parse(input);",
			filename: 'user.ts',
			name: 'a parsed value',
		},
		{
			code: "import { z } from 'zod';\nconst User = z.object({ name: z.string() });\nconst jsonSchema = z.toJSONSchema(User);",
			filename: 'user.ts',
			name: 'a JSON Schema document',
		},
		{
			code: 'const userSchema = create({ name: string() });',
			filename: 'user.ts',
			name: 'a value that no schema library built',
		},
	],
});
