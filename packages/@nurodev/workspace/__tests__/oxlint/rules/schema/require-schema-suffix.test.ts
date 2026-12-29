import { requireSchemaSuffix } from '#/oxlint/rules/schema/require-schema-suffix.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('schema/require-schema-suffix', requireSchemaSuffix, {
	invalid: [
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const User = z.object({
					name: z.string(),
				});
			`,
			errors: [
				{
					data: {
						name: 'User',
					},
					messageId: 'requireSchemaSuffix',
				},
			],
			filename: 'user.ts',
			name: 'a PascalCase name without a `Schema` suffix',
			output: dedent /* javascript */ `
				import { z } from 'zod';
				const UserSchema = z.object({
					name: z.string(),
				});
			`,
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				export const user = z.object({
					name: z.string(),
				});
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a camelCase name without a `Schema` suffix',
			output: null,
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const USER_SCHEMA = z.object({
					name: z.string(),
				});
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a constant-case name with a `SCHEMA` suffix',
			output: null,
		},
		{
			code: dedent /* javascript */ `
				import * as v from 'valibot';
				const User = v.object({
					name: v.string(),
				});
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a valibot schema from a namespace import',
			output: dedent /* javascript */ `
				import * as v from 'valibot';
				const UserSchema = v.object({
					name: v.string(),
				});
			`,
		},
		{
			code: dedent /* javascript */ `
				import { object, string } from 'valibot';
				const User = object({
					name: string(),
				});
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a valibot schema from a named import',
			output: dedent /* javascript */ `
				import { object, string } from 'valibot';
				const UserSchema = object({
					name: string(),
				});
			`,
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const UserSchema = z.object({
					name: z.string(),
				});
				const Admin = UserSchema.extend({
					role: z.string(),
				});
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a schema built from another schema',
			output: dedent /* javascript */ `
				import { z } from 'zod';
				const UserSchema = z.object({
					name: z.string(),
				});
				const AdminSchema = UserSchema.extend({
					role: z.string(),
				});
			`,
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				function createUser() {
					const input = z.object({
						name: z.string(),
					});
					return input;
				}
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a schema inside a function',
			output: dedent /* javascript */ `
				import { z } from 'zod';
				function createUser() {
					const inputSchema = z.object({
						name: z.string(),
					});
					return inputSchema;
				}
			`,
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				let user = z.object({});
				user = user.strict();
				({ user } = schemas);
				({ user = user } = schemas);
				export default { user };
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a schema that is assigned again',
			output: dedent /* javascript */ `
				import { z } from 'zod';
				let userSchema = z.object({});
				userSchema = userSchema.strict();
				({ user: userSchema } = schemas);
				({ user: userSchema = userSchema } = schemas);
				export default { user: userSchema };
			`,
		},
		{
			code: dedent /* typescript */ `
				import { z } from 'zod';
				const User = z.object({});
				type User = z.infer<typeof User>;
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a schema that shares its name with its type',
			output: null,
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const User = z.object({});
				const Admin = User.extend({});
			`,
			errors: 2,
			filename: 'user.ts',
			name: 'two schemas whose fixes overlap',
			output: dedent /* javascript */ `
				import { z } from 'zod';
				const UserSchema = z.object({});
				const Admin = UserSchema.extend({});
			`,
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				export const UserSchema = z.object({
					name: z.string(),
				});
				export type User = z.infer<typeof UserSchema>;
			`,
			filename: 'user.ts',
			name: 'a schema named after its type, plus `Schema`',
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const Schema = z.object({
					name: z.string(),
				});
			`,
			filename: 'user.ts',
			name: 'a schema named `Schema`',
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const UserSchema = z.object({
					name: z.string(),
				});
				const user = UserSchema.parse(input);
				const result = UserSchema.safeParse(input);
			`,
			filename: 'user.ts',
			name: 'a parsed value',
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const UserSchema = z.object({
					name: z.string(),
				});
				const user = UserSchema.parse(input);
				const name = user.name.trim();
			`,
			filename: 'user.ts',
			name: 'a value built from a parsed value',
		},
		{
			code: dedent /* javascript */ `
				import * as v from 'valibot';
				const UserSchema = v.object({
					name: v.string(),
				});
				const user = v.parse(UserSchema, input);
				const isUser = v.is(UserSchema, input);
			`,
			filename: 'user.ts',
			name: 'a value that valibot read through a schema',
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const UserSchema = z.object({
					name: z.string(),
				});
				const document = z.toJSONSchema(UserSchema);
			`,
			filename: 'user.ts',
			name: 'a JSON Schema document',
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const message = z.prettifyError(error);
			`,
			filename: 'user.ts',
			name: 'a formatted error',
		},
		{
			code: dedent /* javascript */ `
				const user = create({
					name: string(),
				});
			`,
			filename: 'user.ts',
			name: 'a value that no schema library built',
		},
		{
			code: dedent /* javascript */ `
				import { object } from 'other';
				const user = object({});
			`,
			filename: 'user.ts',
			name: 'a call to an import from another module',
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const limit = 10;
				const { shape } = z.object({});
			`,
			filename: 'user.ts',
			name: 'a value that is not a call, and a destructured name',
		},
	],
});
