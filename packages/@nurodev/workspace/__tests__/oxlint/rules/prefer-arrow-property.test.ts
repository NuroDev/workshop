import { it } from 'vite-plus/test';

import { preferArrowProperty } from '#/oxlint/rules/prefer-arrow-property.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/prefer-arrow-property']).toBe('error');
});

it('leaves functions out of the built-in shorthand rule', ({ expect }) => {
	expect(oxlint.rules['object-shorthand']).toEqual(['error', 'properties']);
});

ruleTester.run('prefer-arrow-property', preferArrowProperty, {
	invalid: [
		{
			code: 'const object = { foo() {} };',
			errors: [{ messageId: 'preferArrowProperty' }],
			filename: 'object.ts',
			name: 'a method',
		},
		{
			code: 'const object = { async foo() {} };',
			errors: 1,
			filename: 'object.ts',
			name: 'an async method',
		},
		{
			code: "const object = { ['foo']() {} };",
			errors: 1,
			filename: 'object.ts',
			name: 'a computed method',
		},
		{
			code: 'const object = { foo: function () {} };',
			errors: 1,
			filename: 'object.ts',
			name: 'a `function` expression',
		},
		{
			code: 'export default { fetch(request) { return handle(request); } };',
			errors: 1,
			filename: 'worker.ts',
			name: 'a method of a default export',
		},
	],
	valid: [
		{
			code: 'const object = { foo: () => {} };',
			filename: 'object.ts',
			name: 'an arrow function',
		},
		{
			code: 'const object = { foo: async () => {} };',
			filename: 'object.ts',
			name: 'an async arrow function',
		},
		{
			code: 'const object = { foo, bar: 1, baz: getBaz };',
			filename: 'object.ts',
			name: 'properties that are not inline functions',
		},
		{
			code: 'const object = { get foo() { return 1; }, set foo(value) {} };',
			filename: 'object.ts',
			name: 'a getter and a setter',
		},
		{
			code: 'const object = { *foo() {}, bar: function* () {} };',
			filename: 'object.ts',
			name: 'generators',
		},
		{
			code: 'class User { getName() {} }',
			filename: 'user.ts',
			name: 'a class method',
		},
	],
});
