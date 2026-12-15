import { it } from 'vite-plus/test';

import { noThrow } from '#/oxlint/rules/result/no-throw.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/result/no-throw']).toBe('error');
});

it('is off in tests', ({ expect }) => {
	expect(oxlint.overrides).toContainEqual(
		expect.objectContaining({
			files: ['**/__tests__/**'],
			rules: expect.objectContaining({ 'nurodev/result/no-throw': 'off' }),
		}),
	);
});

ruleTester.run('result/no-throw', noThrow, {
	invalid: [
		{
			code: "function getUser(id) { throw new Error('not found'); }",
			errors: [{ messageId: 'noThrow' }],
			filename: 'user.ts',
			name: 'a thrown error',
		},
		{
			code: 'async function getUser(id) { if (!id) { throw new MissingId(); } return load(id); }',
			errors: 1,
			filename: 'user.ts',
			name: 'a throw in an async function',
		},
		{
			code: 'function getUser(id) { try { return load(id); } catch (error) { throw error; } }',
			errors: 1,
			filename: 'user.ts',
			name: 'a rethrow',
		},
		{
			code: "throw new Error('unsupported runtime');",
			errors: 1,
			filename: 'user.ts',
			name: 'a throw at the top level',
		},
		{
			code: "async function run(event, step) { if (!event.payload) { throw new NonRetryableError('empty'); } await step.do('charge', async () => charge()); }",
			errors: 1,
			filename: 'order.ts',
			name: 'a throw beside the steps of a Workflow',
		},
	],
	valid: [
		{
			code: 'function getUser(id) { return id ? Result.ok(load(id)) : Result.err(new MissingId()); }',
			filename: 'user.ts',
			name: 'a function that returns a `Result`',
		},
		{
			code: 'function readManifest(path) { try { return parse(path); } catch { return undefined; } }',
			filename: 'manifest.ts',
			name: 'a `try` that handles its error',
		},
		{
			code: "class Order extends WorkflowEntrypoint { async run(event, step) { await step.do('charge', async () => { const response = await charge(); if (!response.ok) { throw new NonRetryableError('declined'); } }); } }",
			filename: 'order.ts',
			name: 'a throw in a Workflow step, which fails the step',
		},
	],
});
