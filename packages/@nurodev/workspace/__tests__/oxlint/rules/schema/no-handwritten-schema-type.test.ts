import { it } from 'vite-plus/test';

import { noHandwrittenSchemaType } from '#/oxlint/rules/schema/no-handwritten-schema-type.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/schema/no-handwritten-schema-type']).toBe('error');
});

ruleTester.run('schema/no-handwritten-schema-type', noHandwrittenSchemaType, {
	invalid: [
		{
			code: 'export interface User { id: string }',
			errors: [{ data: { name: 'User' }, messageId: 'noHandwrittenSchemaType' }],
			filename: '/repo/packages/api/src/schemas/user.ts',
			name: 'an interface in a schema file',
		},
		{
			code: 'type User = { id: string };',
			errors: [{ data: { name: 'User' }, messageId: 'noHandwrittenSchemaType' }],
			filename: '/repo/packages/api/src/features/schemas/nested/user.ts',
			name: 'an object type in a nested schema folder',
		},
	],
	valid: [
		{
			code: "export const UserSchema = z.object({ id: z.string() }); export type User = z.infer<typeof UserSchema>; type Id = User['id']; type Status = 'on' | 'off';",
			filename: '/repo/packages/api/src/schemas/user.ts',
			name: 'types derived from a schema, and types that are not objects',
		},
		{
			code: 'export interface User { id: string }',
			filename: '/repo/packages/api/src/client.ts',
			name: 'an interface outside a schema folder',
		},
		{
			code: 'interface Fixture { id: string }',
			filename: '/repo/packages/api/__tests__/schemas/user.test.ts',
			name: 'an interface in the tests of a schema',
		},
	],
});
