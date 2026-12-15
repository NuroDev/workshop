import { it } from 'vite-plus/test';

import { noTryCatch } from '#/oxlint/rules/result/no-try-catch.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/result/no-try-catch']).toBe('error');
});

it('is off in tests', ({ expect }) => {
	expect(oxlint.overrides).toContainEqual(
		expect.objectContaining({
			files: ['**/__tests__/**'],
			rules: expect.objectContaining({ 'nurodev/result/no-try-catch': 'off' }),
		}),
	);
});

ruleTester.run('result/no-try-catch', noTryCatch, {
	invalid: [
		{
			code: 'function readManifest(path) { try { return parse(path); } catch { return undefined; } }',
			errors: [{ messageId: 'noTryCatch' }],
			filename: 'manifest.ts',
			name: 'a `catch` that swallows the error',
		},
		{
			code: 'async function getUser(id) { try { return await load(id); } catch (error) { log(error); return null; } }',
			errors: 1,
			filename: 'user.ts',
			name: 'a `catch` around an awaited call',
		},
		{
			code: 'function getUser(id) { try { return load(id); } catch (error) { report(error); } finally { close(); } }',
			errors: 1,
			filename: 'user.ts',
			name: 'a `catch` with a `finally`',
		},
	],
	valid: [
		{
			code: 'function readManifest(path) { return Result.try(() => parse(path)); }',
			filename: 'manifest.ts',
			name: 'a call wrapped in `Result.try`',
		},
		{
			code: 'async function getUser(id) { return Result.tryPromise(() => load(id)); }',
			filename: 'user.ts',
			name: 'a promise wrapped in `Result.tryPromise`',
		},
		{
			code: 'function getUser(id) { try { return load(id); } finally { close(); } }',
			filename: 'user.ts',
			name: 'a `try` with only a `finally`',
		},
	],
});
