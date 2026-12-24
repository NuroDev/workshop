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
			filename: 'user.ts',
			name: 'a prefixed interface',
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
