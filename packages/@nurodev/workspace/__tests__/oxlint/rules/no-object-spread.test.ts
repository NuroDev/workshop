import { it } from 'vite-plus/test';

import { noObjectSpread } from '#/oxlint/rules/no-object-spread.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/no-object-spread']).toBe('error');
});

ruleTester.run('no-object-spread', noObjectSpread, {
	invalid: [
		{
			code: 'const copy = { ...original };',
			errors: [{ messageId: 'noObjectSpread' }],
			name: 'a copy',
		},
		{
			code: 'const merged = { ...defaults, name, ...overrides };',
			errors: 2,
			name: 'every spread in a merge',
		},
		{
			code: 'const task = { command, ...(dependsOn && { dependsOn }) };',
			errors: 1,
			name: 'a conditional spread',
		},
		{
			code: 'const config = { options: { ...base.options, strict: true } };',
			errors: 1,
			name: 'a spread in a nested object',
		},
		{
			code: 'call({ ...options });',
			errors: 1,
			name: 'a spread in an argument',
		},
	],
	valid: [
		{
			code: 'const config = { name, options: base.options };',
			name: 'explicit properties',
		},
		{
			code: 'const all = [...first, ...second];',
			name: 'an array spread',
		},
		{
			code: 'call(...args);',
			name: 'an argument spread',
		},
		{
			code: 'const { name, ...rest } = user;',
			name: 'object rest destructuring',
		},
		{
			code: 'function pick({ name, ...rest }) { return rest; }',
			name: 'object rest in a parameter',
		},
	],
});
