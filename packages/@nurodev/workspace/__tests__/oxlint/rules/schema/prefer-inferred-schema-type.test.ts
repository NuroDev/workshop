import { preferInferredSchemaType } from '#/oxlint/rules/schema/prefer-inferred-schema-type.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const ERROR = {
	data: {
		name: 'User',
		schema: 'UserSchema',
	},
	messageId: 'preferInferredSchemaType',
};

ruleTester.run('schema/prefer-inferred-schema-type', preferInferredSchemaType, {
	invalid: [
		{
			code: dedent /* typescript */ `
				const UserSchema = z.object({
					id: z.string(),
				});
				type User = { id: string };
			`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'a type written by hand beside its schema',
		},
		{
			code: dedent /* typescript */ `
				export const UserSchema = z.object({
					id: z.string(),
				});
				export interface User {
					id: string;
				}
			`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'an exported interface beside its schema',
		},
		{
			code: dedent /* typescript */ `
				import { UserSchema } from '#/schemas/user.ts';
				type User = { id: string };
			`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'a type written by hand beside an imported schema',
		},
		{
			code: dedent /* typescript */ `
				type User = z.infer<typeof AccountSchema>;
				const UserSchema = z.object({
					id: z.string(),
				});
			`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'a type derived from another schema',
		},
		{
			code: dedent /* typescript */ `
				const UserSchema = z.object({
					id: z.string(),
				});
				type User = Account;
			`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'an alias of another type',
		},
		{
			code: dedent /* typescript */ `
				const { object, string } = z;
				const UserSchema = object({
					id: string(),
				});
				type User = { id: string };
			`,
			errors: [ERROR],
			filename: 'user.ts',
			name: 'a type written by hand beside a destructured variable',
		},
	],
	valid: [
		{
			code: dedent /* typescript */ `
				const UserSchema = z.object({
					id: z.string(),
				});
				type User = z.infer<typeof UserSchema>;
			`,
			filename: 'user.ts',
			name: 'a type inferred with zod',
		},
		{
			code: dedent /* typescript */ `
				export const UserSchema = v.object({
					id: v.string(),
				});
				export type User = v.InferOutput<typeof UserSchema>;
			`,
			filename: 'user.ts',
			name: 'a type inferred with valibot',
		},
		{
			code: dedent /* typescript */ `
				import { UserSchema } from '#/schemas/user.ts';
				type User = StandardSchemaV1.InferOutput<typeof UserSchema>;
			`,
			filename: 'user.ts',
			name: 'a type inferred from an imported schema',
		},
		{
			code: dedent /* typescript */ `
				const UserSchema = z.object({
					id: z.string(),
				});
				interface UserOptions {
					retries: number;
				}
				type Account = { id: string };
			`,
			filename: 'user.ts',
			name: 'types with no schema named after them',
		},
		{
			code: dedent /* typescript */ `
				interface User {
					id: string;
				}
			`,
			filename: 'user.ts',
			name: 'a type in a file without the schema',
		},
	],
});
