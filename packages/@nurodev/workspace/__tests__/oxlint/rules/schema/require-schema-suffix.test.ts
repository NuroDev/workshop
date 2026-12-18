import { requireSchemaSuffix } from '#/oxlint/rules/schema/require-schema-suffix.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('schema/require-schema-suffix', requireSchemaSuffix, {
	invalid: [
		{
			code: /* javascript */ `import { z } from 'zod';\nconst User = z.object({ name: z.string() });`,
			errors: [{ data: { name: 'User' }, messageId: 'requireSchemaSuffix' }],
			filename: 'user.ts',
			name: 'a PascalCase name without a `Schema` suffix',
		},
		{
			code: /* javascript */ `import { z } from 'zod';\nexport const user = z.object({ name: z.string() });`,
			errors: 1,
			filename: 'user.ts',
			name: 'a camelCase name without a `Schema` suffix',
		},
		{
			code: /* javascript */ `import { z } from 'zod';\nconst USER_SCHEMA = z.object({ name: z.string() });`,
			errors: 1,
			filename: 'user.ts',
			name: 'a constant-case name with a `SCHEMA` suffix',
		},
		{
			code: /* javascript */ `import * as v from 'valibot';\nconst User = v.object({ name: v.string() });`,
			errors: 1,
			filename: 'user.ts',
			name: 'a valibot schema from a namespace import',
		},
		{
			code: /* javascript */ `import { object, string } from 'valibot';\nconst User = object({ name: string() });`,
			errors: 1,
			filename: 'user.ts',
			name: 'a valibot schema from a named import',
		},
		{
			code: /* javascript */ `import { z } from 'zod';\nconst UserSchema = z.object({ name: z.string() });\nconst Admin = UserSchema.extend({ role: z.string() });`,
			errors: 1,
			filename: 'user.ts',
			name: 'a schema built from another schema',
		},
		{
			code: /* javascript */ `import { z } from 'zod';\nfunction createUser() { const input = z.object({ name: z.string() }); return input; }`,
			errors: 1,
			filename: 'user.ts',
			name: 'a schema inside a function',
		},
	],
	valid: [
		{
			code: /* javascript */ `import { z } from 'zod';\nexport const UserSchema = z.object({ name: z.string() });\nexport type User = z.infer<typeof UserSchema>;`,
			filename: 'user.ts',
			name: 'a schema named after its type, plus `Schema`',
		},
		{
			code: /* javascript */ `import { z } from 'zod';\nconst Schema = z.object({ name: z.string() });`,
			filename: 'user.ts',
			name: 'a schema named `Schema`',
		},
		{
			code: /* javascript */ `import { z } from 'zod';\nconst UserSchema = z.object({ name: z.string() });\nconst user = UserSchema.parse(input);\nconst result = UserSchema.safeParse(input);`,
			filename: 'user.ts',
			name: 'a parsed value',
		},
		{
			code: /* javascript */ `import { z } from 'zod';\nconst UserSchema = z.object({ name: z.string() });\nconst user = UserSchema.parse(input);\nconst name = user.name.trim();`,
			filename: 'user.ts',
			name: 'a value built from a parsed value',
		},
		{
			code: /* javascript */ `import * as v from 'valibot';\nconst UserSchema = v.object({ name: v.string() });\nconst user = v.parse(UserSchema, input);\nconst isUser = v.is(UserSchema, input);`,
			filename: 'user.ts',
			name: 'a value that valibot read through a schema',
		},
		{
			code: /* javascript */ `import { z } from 'zod';\nconst UserSchema = z.object({ name: z.string() });\nconst document = z.toJSONSchema(UserSchema);`,
			filename: 'user.ts',
			name: 'a JSON Schema document',
		},
		{
			code: /* javascript */ `import { z } from 'zod';\nconst message = z.prettifyError(error);`,
			filename: 'user.ts',
			name: 'a formatted error',
		},
		{
			code: /* javascript */ `const user = create({ name: string() });`,
			filename: 'user.ts',
			name: 'a value that no schema library built',
		},
		{
			code: /* javascript */ `import { object } from 'other';\nconst user = object({});`,
			filename: 'user.ts',
			name: 'a call to an import from another module',
		},
		{
			code: /* javascript */ `import { z } from 'zod';\nconst limit = 10;\nconst { shape } = z.object({});`,
			filename: 'user.ts',
			name: 'a value that is not a call, and a destructured name',
		},
	],
});
