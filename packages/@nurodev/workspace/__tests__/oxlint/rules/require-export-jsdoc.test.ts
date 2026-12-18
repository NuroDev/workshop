import { requireExportJsdoc } from '#/oxlint/rules/require-export-jsdoc.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('require-export-jsdoc', requireExportJsdoc, {
	invalid: [
		{
			code: /* javascript */ `export function getUser(id) { return load(id); }`,
			errors: [{ data: { kind: 'function' }, messageId: 'requireExportJsdoc' }],
			name: 'an exported function',
		},
		{
			code: /* javascript */ `export class UserStore {}`,
			errors: [{ data: { kind: 'class' }, messageId: 'requireExportJsdoc' }],
			name: 'an exported class',
		},
		{
			code: /* javascript */ `export default async function getUser(id) { return load(id); }`,
			errors: [{ data: { kind: 'function' }, messageId: 'requireExportJsdoc' }],
			name: 'a default export',
		},
		{
			code: /* javascript */ `export default function () {}`,
			errors: [{ data: { kind: 'function' }, messageId: 'requireExportJsdoc' }],
			name: 'a default export without a name',
		},
		{
			code: `// Loads a user.\nexport function getUser(id) { return load(id); }`,
			errors: [{ data: { kind: 'function' }, messageId: 'requireExportJsdoc' }],
			name: 'a line comment',
		},
		{
			code: /* javascript */ `/* Loads a user. */\nexport function getUser(id) { return load(id); }`,
			errors: [{ data: { kind: 'function' }, messageId: 'requireExportJsdoc' }],
			name: 'a block comment that is not JSDoc',
		},
		{
			code: /* javascript */ `/** Loads a user. */\nconst MAX = 1;\nexport function getUser(id) { return load(id); }`,
			errors: [{ data: { kind: 'function' }, messageId: 'requireExportJsdoc' }],
			name: 'a JSDoc comment that belongs to another statement',
		},
	],
	valid: [
		{
			code: /* javascript */ `/**\n * Loads a user.\n */\nexport function getUser(id) { return load(id); }`,
			name: 'a documented function',
		},
		{
			code: /* javascript */ `/** Stores users. */\nexport class UserStore {}`,
			name: 'a documented class',
		},
		{
			code: /* javascript */ `/** Loads a user. */\nexport default function getUser(id) { return load(id); }`,
			name: 'a documented default export',
		},
		{
			code: /* javascript */ `function getUser(id) { return load(id); }\nclass UserStore {}`,
			name: 'a function and a class that are not exported',
		},
		{
			code: /* javascript */ `export const MAX_USERS = 10;\nfunction load(id) { return id; }\nexport const getUser = (id) => load(id);\nexport { load };\nexport * from './users.ts';`,
			name: 'exports that are not a function or class declaration',
		},
		{
			code: /* typescript */ `export interface User { id: string }\nexport type UserId = string;`,
			filename: 'user.ts',
			name: 'exported types',
		},
	],
});
