import { noInterfacePrefix } from '#/oxlint/rules/typescript/no-interface-prefix.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('typescript/no-interface-prefix', noInterfacePrefix, {
	invalid: [
		{
			code: dedent /* typescript */ `
				interface IUser {
					name: string;
				}
			`,
			errors: [
				{
					data: {
						name: 'User',
						prefixed: 'IUser',
					},
					messageId: 'noInterfacePrefix',
				},
			],
			filename: 'user.mts',
			name: 'a prefixed interface',
			output: dedent /* typescript */ `
				interface User {
					name: string;
				}
			`,
		},
		{
			code: dedent /* typescript */ `
				export type IUserOptions = Partial<UserOptions>;
			`,
			errors: [
				{
					data: {
						name: 'UserOptions',
						prefixed: 'IUserOptions',
					},
					messageId: 'noInterfacePrefix',
				},
			],
			filename: 'user.ts',
			name: 'a prefixed type alias',
			output: null,
		},
		{
			code: dedent /* typescript */ `
				interface IBox<Item> {
					item: Item;
					next: IBox<Item> | null;
				}
				interface Crate extends IBox<string> {}
				class Parcel implements IBox<string> {
					item: IBox<string>['item'] = '';
					next = null;
				}
				export default function open(box: unknown): box is IBox<string> {
					return (box as IBox<string>).next === null;
				}
			`,
			errors: 1,
			filename: 'box.ts',
			name: 'a prefixed interface with references of each kind',
			output: dedent /* typescript */ `
				interface Box<Item> {
					item: Item;
					next: Box<Item> | null;
				}
				interface Crate extends Box<string> {}
				class Parcel implements Box<string> {
					item: Box<string>['item'] = '';
					next = null;
				}
				export default function open(box: unknown): box is Box<string> {
					return (box as Box<string>).next === null;
				}
			`,
		},
		{
			code: dedent /* typescript */ `
				interface IUser {}
				export type { IUser };
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a type that an export list names',
			output: null,
		},
		{
			code: dedent /* typescript */ `
				export default interface IUser {}
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a default export',
			output: null,
		},
		{
			code: dedent /* typescript */ `
				import type { Account } from './account.ts';
				interface IUser extends Account {}
			`,
			errors: 1,
			filename: 'user.d.ts',
			name: 'a type in a declaration file, which exports it',
			output: null,
		},
		{
			code: dedent /* typescript */ `
				interface IUser {}
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a type in a script, which other scripts can see',
			output: null,
		},
		{
			code: dedent /* typescript */ `
				export {};
				declare global {
					interface IUser {}
				}
				declare module 'users' {
					interface IAccount {}
				}
				namespace Users {
					interface ITeam {}
				}
			`,
			errors: 3,
			filename: 'user.ts',
			name: 'types in a global, module or namespace block',
			output: null,
		},
		{
			code: dedent /* typescript */ `
				interface IUser {
					name: string;
				}
				interface IUser {
					age: number;
				}
			`,
			errors: 2,
			filename: 'user.mts',
			name: 'an interface with two declarations',
			output: null,
		},
		{
			code: dedent /* typescript */ `
				interface IUser {}
				type Row = User;
			`,
			errors: 1,
			filename: 'user.mts',
			name: 'a type whose new name is in use',
			output: null,
		},
		{
			code: dedent /* typescript */ `
				interface IResponse {}
			`,
			errors: 1,
			filename: 'user.mts',
			name: 'a type whose new name is a global',
			output: null,
		},
	],
	valid: [
		{
			code: dedent /* typescript */ `
				interface User {
					name: string;
				}
				type Identity = User;
				interface Image {
					url: string;
				}
			`,
			filename: 'user.ts',
			name: 'a name that only starts with the letter',
		},
		{
			code: dedent /* typescript */ `
				interface IPAddress {
					value: string;
				}
				type IOError = Error;
				interface I {
					value: string;
				}
			`,
			filename: 'user.ts',
			name: 'an initialism and a single letter',
		},
		{
			code: dedent /* typescript */ `
				class IUser {}
				const IAccount = 1;
				function IHandler(): void {}
			`,
			filename: 'user.ts',
			name: 'a value that is not a type',
		},
	],
});
