import { noAwaitBetweenWrites } from '#/oxlint/rules/cloudflare/durable-objects/no-await-between-writes.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run(
	'cloudflare/durable-objects/no-await-between-writes',
	noAwaitBetweenWrites,
	{
		invalid: [
			{
				code: dedent /* javascript */ `
					class Account extends DurableObject {
						async transfer(from, to, amount) {
							await this.ctx.storage.put(from, 0);
							await this.ctx.storage.put(to, amount);
						}
					}
				`,
				errors: [
					{
						messageId: 'noAwaitBetweenWrites',
					},
				],
				name: 'two awaited writes',
			},
			{
				code: dedent /* javascript */ `
					class Account extends DurableObject {
						async close(id) {
							this.ctx.storage.delete(id);
							await notify(id);
							this.ctx.storage.deleteAll();
						}
					}
				`,
				errors: [
					{
						messageId: 'noAwaitBetweenWrites',
					},
				],
				name: 'an `await` on other work between two writes',
			},
			{
				code: dedent /* javascript */ `
					class Account extends DurableObject {
						async transfer(from, to) {
							this.ctx.storage.sql.exec('UPDATE accounts SET balance = 0 WHERE id = ?', from);
							await log();
							this.ctx.storage.sql.exec(\`INSERT INTO ledger (id) VALUES (?)\`, to);
						}
					}
				`,
				errors: [
					{
						messageId: 'noAwaitBetweenWrites',
					},
				],
				name: 'SQL writes',
			},
			{
				code: dedent /* javascript */ `
					class Account extends DurableObject {
						async reset() {
							await this.ctx.storage.put('a', 1);
							await this.ctx.storage.put('b', 2);
							await this.ctx.storage.put('c', 3);
						}
					}
				`,
				errors: 2,
				name: 'each write after the first',
			},
			{
				code: dedent /* javascript */ `
					const reset = async (ctx) => {
						await ctx.storage.put('a', 1);
						await ctx.storage.put('b', 2);
					};
				`,
				errors: [
					{
						messageId: 'noAwaitBetweenWrites',
					},
				],
				name: 'writes in an arrow function',
			},
			{
				code: dedent /* javascript */ `
					await ctx.storage.put('a', 1);
					ctx.storage.put('b', 2);
				`,
				errors: [
					{
						messageId: 'noAwaitBetweenWrites',
					},
				],
				name: 'writes at the top level of a module',
			},
		],
		valid: [
			{
				code: dedent /* javascript */ `
					class Account extends DurableObject {
						async transfer(from, to, amount) {
							this.ctx.storage.put(from, 0);
							this.ctx.storage.put(to, amount);
							await this.ctx.storage.sync();
						}
					}
				`,
				name: 'writes with no `await` between them',
			},
			{
				code: dedent /* javascript */ `
					class Account extends DurableObject {
						async transfer(from, to, amount) {
							await this.ctx.storage.put({
								[from]: 0,
								[to]: amount,
							});
						}
					}
				`,
				name: 'one batched write',
			},
			{
				code: dedent /* javascript */ `
					class Account extends DurableObject {
						async increment() {
							const value = (await this.ctx.storage.get('count')) ?? 0;
							await this.ctx.storage.put('count', value + 1);
						}
					}
				`,
				name: 'a read, then a write',
			},
			{
				code: dedent /* javascript */ `
					class Account extends DurableObject {
						async list() {
							this.ctx.storage.sql.exec('INSERT INTO log (at) VALUES (?)', Date.now());
							await notify();
							this.ctx.storage.sql.exec('SELECT * FROM log');
							this.ctx.storage.sql.exec(query);
						}
					}
				`,
				name: 'SQL that reads, and SQL that is not a literal',
			},
			{
				code: dedent /* javascript */ `
					class Account extends DurableObject {
						async save(items) {
							await this.ctx.storage.put('started', true);
							items.forEach((item) => {
								this.ctx.storage.put(item.id, item);
							});
						}
					}
				`,
				name: 'a write in a callback, which is another function',
			},
			{
				code: dedent /* javascript */ `
					class Account extends DurableObject {
						async run() {
							await this.ctx.storage.setAlarm(Date.now());
							await this.ctx.storage.put('ran', true);
							await this.cache.put('ran', true);
							this.ctx.sql.exec('DELETE FROM log');
							this.ctx.storage.kv.exec('DELETE FROM log');
						}
					}
				`,
				name: 'an alarm, and calls that are not storage writes',
			},
			{
				code: dedent /* javascript */ `
					async function reset(storage) {
						await storage.put('a', 1);
						await storage.put('b', 2);
					}
				`,
				name: 'a write through a bare `storage` parameter',
			},
		],
	},
);
