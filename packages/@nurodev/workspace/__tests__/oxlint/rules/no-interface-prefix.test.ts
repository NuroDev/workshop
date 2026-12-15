import { it } from 'vite-plus/test';

import { noInterfacePrefix } from '#/oxlint/rules/no-interface-prefix.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/no-interface-prefix']).toBe('error');
});

ruleTester.run('no-interface-prefix', noInterfacePrefix, {
	invalid: [
		{
			code: 'interface IUser { name: string }',
			errors: [
				{
					data: { name: 'User', prefixed: 'IUser' },
					messageId: 'noInterfacePrefix',
				},
			],
			filename: 'user.ts',
			name: 'a prefixed interface',
		},
		{
			code: 'export type IUserOptions = Partial<UserOptions>;',
			errors: [
				{
					data: { name: 'UserOptions', prefixed: 'IUserOptions' },
					messageId: 'noInterfacePrefix',
				},
			],
			filename: 'user.ts',
			name: 'a prefixed type alias',
		},
	],
	valid: [
		{
			code: 'interface User { name: string } type Identity = User; interface Image { url: string }',
			filename: 'user.ts',
			name: 'a name that only starts with the letter',
		},
		{
			code: 'interface IPAddress { value: string } type IOError = Error; interface I { value: string }',
			filename: 'user.ts',
			name: 'an initialism and a single letter',
		},
		{
			code: 'class IUser {} const IAccount = 1; function IHandler(): void {}',
			filename: 'user.ts',
			name: 'a value that is not a type',
		},
	],
});
