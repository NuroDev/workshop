import { preferInferredSchemaType } from '#/oxlint/rules/schema/prefer-inferred-schema-type.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const ERROR = {
	data: { name: 'User', schema: 'UserSchema' },
	messageId: 'preferInferredSchemaType',
};

ruleTester.run('schema/prefer-inferred-schema-type', preferInferredSchemaType, {
	invalid: [
		{
			code: /* typescript */ `const UserSchema = z.object({ id: z.string() });\ntype User = { id: string };`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'a type written by hand beside its schema',
		},
		{
			code: /* typescript */ `export const UserSchema = z.object({ id: z.string() });\nexport interface User { id: string }`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'an exported interface beside its schema',
		},
		{
			code: /* typescript */ `import { UserSchema } from '#/schemas/user.ts';\ntype User = { id: string };`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'a type written by hand beside an imported schema',
		},
		{
			code: /* typescript */ `type User = z.infer<typeof AccountSchema>;\nconst UserSchema = z.object({ id: z.string() });`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'a type derived from another schema',
		},
		{
			code: /* typescript */ `const UserSchema = z.object({ id: z.string() });\ntype User = Account;`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'an alias of another type',
		},
		{
			code: /* typescript */ `const { object, string } = z;\nconst UserSchema = object({ id: string() });\ntype User = { id: string };`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'a type written by hand beside a destructured variable',
		},
	],
	valid: [
		{
			code: /* typescript */ `const UserSchema = z.object({ id: z.string() });\ntype User = z.infer<typeof UserSchema>;`,
			filename: 'user.ts',
			name: 'a type inferred with zod',
		},
		{
			code: /* typescript */ `export const UserSchema = v.object({ id: v.string() });\nexport type User = v.InferOutput<typeof UserSchema>;`,
			filename: 'user.ts',
			name: 'a type inferred with valibot',
		},
		{
			code: /* typescript */ `import { UserSchema } from '#/schemas/user.ts';\ntype User = StandardSchemaV1.InferOutput<typeof UserSchema>;`,
			filename: 'user.ts',
			name: 'a type inferred from an imported schema',
		},
		{
			code: /* typescript */ `const UserSchema = z.object({ id: z.string() });\ninterface UserOptions { retries: number }\ntype Account = { id: string };`,
			filename: 'user.ts',
			name: 'types with no schema named after them',
		},
		{
			code: /* typescript */ `interface User { id: string }`,
			filename: 'user.ts',
			name: 'a type in a file without the schema',
		},
	],
});
