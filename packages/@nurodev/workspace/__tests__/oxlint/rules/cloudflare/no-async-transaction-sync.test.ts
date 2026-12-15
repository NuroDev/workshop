import { it } from 'vite-plus/test';

import { noAsyncTransactionSync } from '#/oxlint/rules/cloudflare/no-async-transaction-sync.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/no-async-transaction-sync']).toBe('error');
});

ruleTester.run('cloudflare/no-async-transaction-sync', noAsyncTransactionSync, {
	invalid: [
		{
			code: "this.ctx.storage.transactionSync(async () => { await load(); }); storage.transactionSync(async function () { sql.exec('DELETE FROM users'); });",
			errors: [
				{ messageId: 'noAsyncTransactionSync' },
				{ messageId: 'noAsyncTransactionSync' },
			],
			name: 'an async callback',
		},
	],
	valid: [
		{
			code: "this.ctx.storage.transactionSync(() => { sql.exec('DELETE FROM users'); }); this.ctx.storage.transactionSync(removeUsers); this.ctx.storage.transactionSync();",
			name: 'a synchronous callback',
		},
		{
			code: 'this.ctx.storage.transaction(async () => { await load(); }); db.transactionSync(async () => {});',
			name: 'the asynchronous method, and a method of another object',
		},
	],
});
