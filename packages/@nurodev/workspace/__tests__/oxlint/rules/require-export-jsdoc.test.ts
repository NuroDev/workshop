import { requireExportJsdoc } from '#/oxlint/rules/require-export-jsdoc.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('require-export-jsdoc', requireExportJsdoc, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export function getUser(id) {
					return load(id);
				}
			`,
			errors: [
				{
					data: {
						kind: 'function',
					},
					messageId: 'requireExportJsdoc',
				},
			],
			name: 'an exported function',
		},
		{
			code: dedent /* javascript */ `
				export class UserStore {}
			`,
			errors: [
				{
					data: {
						kind: 'class',
					},
					messageId: 'requireExportJsdoc',
				},
			],
			name: 'an exported class',
		},
		{
			code: dedent /* javascript */ `
				export default async function getUser(id) {
					return load(id);
				}
			`,
			errors: [
				{
					data: {
						kind: 'function',
					},
					messageId: 'requireExportJsdoc',
				},
			],
			name: 'a default export',
		},
		{
			code: dedent /* javascript */ `
				export default function () {}
			`,
			errors: [
				{
					data: {
						kind: 'function',
					},
					messageId: 'requireExportJsdoc',
				},
			],
			name: 'a default export without a name',
		},
		{
			code: dedent /* javascript */ `
				// Loads a user.
				export function getUser(id) {
					return load(id);
				}
			`,
			errors: [
				{
					data: {
						kind: 'function',
					},
					messageId: 'requireExportJsdoc',
				},
			],
			name: 'a line comment',
		},
		{
			code: dedent /* javascript */ `
				/* Loads a user. */
				export function getUser(id) {
					return load(id);
				}
			`,
			errors: [
				{
					data: {
						kind: 'function',
					},
					messageId: 'requireExportJsdoc',
				},
			],
			name: 'a block comment that is not JSDoc',
		},
		{
			code: dedent /* javascript */ `
				/**
				 * Loads a user.
				 */
				const MAX = 1;
				export function getUser(id) {
					return load(id);
				}
			`,
			errors: [
				{
					data: {
						kind: 'function',
					},
					messageId: 'requireExportJsdoc',
				},
			],
			name: 'a JSDoc comment that belongs to another statement',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				/**
				 * Loads a user.
				 */
				export function getUser(id) {
					return load(id);
				}
			`,
			name: 'a documented function',
		},
		{
			code: dedent /* javascript */ `
				/**
				 * Stores users.
				 */
				export class UserStore {}
			`,
			name: 'a documented class',
		},
		{
			code: dedent /* javascript */ `
				/**
				 * Loads a user.
				 */
				export default function getUser(id) {
					return load(id);
				}
			`,
			name: 'a documented default export',
		},
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					return load(id);
				}
				class UserStore {}
			`,
			name: 'a function and a class that are not exported',
		},
		{
			code: dedent /* javascript */ `
				export const MAX_USERS = 10;
				function load(id) {
					return id;
				}
				export const getUser = (id) => load(id);
				export { load };
				export * from './users.ts';
			`,
			name: 'exports that are not a function or class declaration',
		},
		{
			code: dedent /* typescript */ `
				export interface User {
					id: string;
				}
				export type UserId = string;
			`,
			filename: 'user.ts',
			name: 'exported types',
		},
	],
});
