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
			{
				code: dedent /* javascript */ `
					class Store extends DurableObject {
						async run() {
							this.ctx.storage.sql.exec('ALTER TABLE a ADD b');
							await log();
							this.ctx.storage.sql.exec('create table c (d)');
							await log();
							this.ctx.storage.sql.exec('DELETE FROM a');
							await log();
							this.ctx.storage.sql.exec('DROP TABLE a');
							await log();
							this.ctx.storage.sql.exec(' REPLACE INTO c (d) VALUES (1)');
						}
					}
				`,
				errors: 4,
				name: 'every other SQL statement that writes',
			},
			{
				code: dedent /* javascript */ `
					class Store extends DurableObject {
						async run() {
							this.ctx.storage.kv.put('a', 1);
							await log();
							this.ctx.storage.kv.delete('b');
						}
					}
				`,
				errors: [
					{
						messageId: 'noAwaitBetweenWrites',
					},
				],
				name: 'writes on `storage.kv`',
			},
			{
				code: dedent /* javascript */ `
					import { DurableKV } from '@nurodev/workers-utils/durable-kv';
					class Store extends DurableObject {
						async run(id, presence) {
							this.kv.put.presence(id, presence);
							await log();
							this.kv.delete.profile(id);
						}
					}
				`,
				errors: [
					{
						messageId: 'noAwaitBetweenWrites',
					},
				],
				name: 'writes on a `DurableKV`',
			},
			{
				code: dedent /* javascript */ `
					import { DurableORM } from '@nurodev/workers-utils/durable-orm';
					class Store extends DurableObject {
						async run(id) {
							this.orm.create.users({ id });
							await log();
							this.orm.update.users({ set, where });
							await log();
							this.orm.delete.users({ where });
						}
					}
				`,
				errors: 2,
				name: 'writes on a `DurableORM`',
			},
			{
				code: dedent /* javascript */ `
					import { DurableKV } from '@nurodev/workers-utils/durable-kv';
					class Store extends DurableObject {
						async run(name, value) {
							this.ctx.storage.kv.put('a', 1);
							await log();
							this.kv.put[name](value);
						}
					}
				`,
				errors: [
					{
						messageId: 'noAwaitBetweenWrites',
					},
				],
				name: 'a raw write, then a write to a `DurableKV` entry that is chosen at run time',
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
			{
				code: dedent /* javascript */ `
					import { DurableKV } from '@nurodev/workers-utils/durable-kv';
					import { DurableORM } from '@nurodev/workers-utils/durable-orm';
					class Store extends DurableObject {
						async run(id) {
							this.ctx.storage.kv.put('a', 1);
							await log();
							this.ctx.storage.kv.get('a');
							this.ctx.storage.kv.list();
							this.kv.get.presence(id);
							this.kv.list.presence();
							this.orm.query.users();
						}
					}
				`,
				name: 'a write, then reads on `storage.kv`, a `DurableKV`, and a `DurableORM`',
			},
			{
				code: dedent /* javascript */ `
					class Store extends DurableObject {
						async run() {
							this.store.put.item(1);
							await log();
							this.store.delete.item();
							await log();
							this.store.create.item({});
							await log();
							this.store.update.item({});
						}
					}
				`,
				name: 'calls like those of a `DurableKV` and a `DurableORM`, in a file that imports neither',
			},
			{
				code: dedent /* javascript */ `
					import { DurableKV } from '@nurodev/workers-utils/durable-kv';
					class Store extends DurableObject {
						async run(user) {
							this.kv.put.user(user);
							await log();
							this.api.create.user(user);
							this.api.update.user(user);
						}
					}
				`,
				name: 'calls like those of a `DurableORM`, in a file that imports only `DurableKV`',
			},
			{
				code: dedent /* javascript */ `
					import { DurableORM } from '@nurodev/workers-utils/durable-orm';
					class Store extends DurableObject {
						async run(user) {
							this.orm.create.users(user);
							await log();
							this.cache.put.user(user);
						}
					}
				`,
				name: 'a call like that of a `DurableKV`, in a file that imports only `DurableORM`',
			},
			{
				code: dedent /* javascript */ `
					import { DurableKV } from '@nurodev/workers-utils/durable-kv';
					class Store extends DurableObject {
						#put = createHandler();

						async run(put) {
							this.kv.put.item(1);
							await log();
							this.kv.keys.item();
							this.handlers[put].run();
							this.#put.run();
							this.put('item');
						}
					}
				`,
				name: 'calls that are not operations of a `DurableKV`, in a file that imports it',
			},
		],
	},
);
