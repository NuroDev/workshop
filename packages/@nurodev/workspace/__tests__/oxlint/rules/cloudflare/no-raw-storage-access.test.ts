import { it } from 'vite-plus/test';

import { noRawStorageAccess } from '#/oxlint/rules/cloudflare/no-raw-storage-access.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/no-raw-storage-access']).toBe('error');
});

ruleTester.run('cloudflare/no-raw-storage-access', noRawStorageAccess, {
	invalid: [
		{
			code: "class Counter extends DurableObject { async load() { return this.ctx.storage.get<number>('count'); } }",
			errors: [{ data: { method: 'get' }, messageId: 'noRawStorageAccess' }],
			filename: '/repo/src/counter.ts',
			name: 'a read that asserts the type of the value',
		},
		{
			code: "state.storage.put('count', 1); state.storage.delete('count'); state.storage.list({ prefix: 'count:' });",
			errors: ['put', 'delete', 'list'].map((method) => ({
				data: { method },
				messageId: 'noRawStorageAccess',
			})),
			filename: '/repo/src/counter.ts',
			name: 'each other method that names a key',
		},
		{
			code: "this.ctx.storage.kv.put('count', 1); this.ctx.storage.transaction(async (txn) => txn.put('count', 1));",
			errors: 2,
			filename: '/repo/src/counter.ts',
			name: 'the synchronous API, and a transaction',
		},
	],
	valid: [
		{
			code: 'this.ctx.storage.setAlarm(Date.now()); this.ctx.storage.deleteAlarm(); readEntry(this.ctx.storage, COUNT_ENTRY);',
			filename: '/repo/src/counter.ts',
			name: 'alarms, and storage passed to a helper',
		},
		{
			code: "cache.get('count'); storage.get('count'); this.storage.get('count'); env.storage.get('count'); env.kv.get('count'); getState().storage.get('count');",
			filename: '/repo/src/counter.ts',
			name: 'a method of another object',
		},
		{
			code: "state.storage.get('count');",
			filename: '/repo/src/utils/storage.ts',
			name: 'the file that defines the keys',
		},
	],
});
