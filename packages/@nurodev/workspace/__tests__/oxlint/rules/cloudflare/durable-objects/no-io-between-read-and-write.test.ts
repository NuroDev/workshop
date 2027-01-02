import { noIoBetweenReadAndWrite } from '#/oxlint/rules/cloudflare/durable-objects/no-io-between-read-and-write.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run(
	'cloudflare/durable-objects/no-io-between-read-and-write',
	noIoBetweenReadAndWrite,
	{
		invalid: [
			{
				code: dedent /* javascript */ `
					class Processor extends DurableObject {
						async process(id) {
							const item = await this.ctx.storage.get(id);
							await fetch(url, {
								body: item,
							});
							await this.ctx.storage.put(id, {
								status: 'done',
							});
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoBetweenReadAndWrite',
					},
				],
				name: 'a `get`, a `fetch`, then a `put`',
			},
			{
				code: dedent /* javascript */ `
					class Processor extends DurableObject {
						async process(id) {
							const [item] = this.ctx.storage.sql
								.exec('SELECT * FROM items WHERE id = ?', id)
								.toArray();
							const result = await this.env.QUEUE.send(item);
							this.ctx.storage.sql.exec(\`UPDATE items SET status = 'done' WHERE id = ?\`, id);
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoBetweenReadAndWrite',
					},
				],
				name: 'SQL, with a call on a binding between',
			},
			{
				code: dedent /* javascript */ `
					class Processor extends DurableObject {
						async process(ids) {
							const items = await this.ctx.storage.list();
							await Promise.all(ids.map((id) => fetch(id)));
							await Promise.all([safeFetch(url)]);
							this.ctx.storage.delete('pending');
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoBetweenReadAndWrite',
					},
				],
				name: 'a `fetch` awaited through `Promise.all`',
			},
			{
				code: dedent /* javascript */ `
					await ctx.storage.get('a');
					await fetch(url);
					ctx.storage.put('a', 1);
				`,
				errors: [
					{
						messageId: 'noIoBetweenReadAndWrite',
					},
				],
				name: 'at the top level of a module',
			},
			{
				code: dedent /* javascript */ `
					class Store extends DurableObject {
						async run() {
							const item = this.ctx.storage.kv.get('item');
							await fetch(url);
							this.ctx.storage.kv.put('item', item);
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoBetweenReadAndWrite',
					},
				],
				name: 'a `get` and a `put` on `storage.kv`',
			},
			{
				code: dedent /* javascript */ `
					class Store extends DurableObject {
						async run() {
							const items = this.ctx.storage.kv.list();
							await fetch(url);
							this.ctx.storage.kv.delete('item');
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoBetweenReadAndWrite',
					},
				],
				name: 'a `list` and a `delete` on `storage.kv`',
			},
			{
				code: dedent /* javascript */ `
					import { DurableKV } from '@nurodev/workers-utils/durable-kv';
					class Store extends DurableObject {
						#kv = new DurableKV({ keys, storage: this.ctx.storage });

						async run(id) {
							const presence = this.#kv.get.presence(id);
							await fetch(url);
							this.#kv.put.presence(id, presence);
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoBetweenReadAndWrite',
					},
				],
				name: 'a `get` and a `put` on a `DurableKV`',
			},
			{
				code: dedent /* javascript */ `
					import { DurableKV } from '@nurodev/workers-utils/durable-kv';
					class Store extends DurableObject {
						async run(id) {
							const presences = this.kv.list.presence();
							await fetch(url);
							this.kv.delete.presence(id);
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoBetweenReadAndWrite',
					},
				],
				name: 'a `list` and a `delete` on a `DurableKV`',
			},
			{
				code: dedent /* javascript */ `
					import { DurableORM } from '@nurodev/workers-utils/durable-orm';
					class Store extends DurableObject {
						async run(id) {
							const users = this.orm.query.users();
							await fetch(url);
							this.orm.create.users({ id });
							this.orm.update.users({ set, where });
							this.orm.delete.users({ where });
						}
					}
				`,
				errors: 3,
				name: 'a `query`, then each write on a `DurableORM`',
			},
			{
				code: dedent /* typescript */ `
					import type { DurableKV } from '@nurodev/workers-utils/durable-kv';
					async function refresh(kv: DurableKV<Keys>): Promise<void> {
						const token = kv.get.token();
						await fetch(url);
						kv.put.token(token);
					}
				`,
				errors: [
					{
						messageId: 'noIoBetweenReadAndWrite',
					},
				],
				filename: 'refresh.ts',
				name: 'a `DurableKV` in a file that imports only the type',
			},
		],
		valid: [
			{
				code: dedent /* javascript */ `
					class Processor extends DurableObject {
						async process(id) {
							const before = await this.ctx.storage.get(id);
							await fetch(url);
							const after = await this.ctx.storage.get(id);
							if (after.version === before.version)
								this.ctx.storage.put(id, {
									status: 'done',
								});
						}
					}
				`,
				name: 'a read again after the I/O',
			},
			{
				code: dedent /* javascript */ `
					class Counter extends DurableObject {
						async increment() {
							const value = (await this.ctx.storage.get('count')) ?? 0;
							await this.ctx.storage.put('count', value + 1);
						}
					}
				`,
				name: 'a read and a write with only storage between',
			},
			{
				code: dedent /* javascript */ `
					class Processor extends DurableObject {
						async process(id) {
							await fetch(url);
							const item = await this.ctx.storage.get(id);
							this.ctx.storage.put(id, item);
						}
					}
				`,
				name: 'I/O before the read',
			},
			{
				code: dedent /* javascript */ `
					class Processor extends DurableObject {
						async process(id) {
							await fetch(url);
							this.ctx.storage.put(id, 1);
						}
					}
				`,
				name: 'I/O before a write with no read',
			},
			{
				code: dedent /* javascript */ `
					class Processor extends DurableObject {
						async process(id) {
							await this.ctx.storage.get(id);
							const pending = fetch(url);
							this.ctx.storage.put(id, 1);
							await this.ctx.storage.getAlarm();
							this.ctx.storage.sql.exec(query);
							this.ctx.storage.sql.exec('PRAGMA table_list');
						}
					}
				`,
				name: 'I/O that is not awaited, and calls that neither read nor write',
			},
			{
				code: dedent /* javascript */ `
					class Processor extends DurableObject {
						async process(id) {
							await this.ctx.storage.get(id);
							await run(async () => fetch(url));
							this.ctx.storage.put(id, 1);
						}
					}
				`,
				name: 'I/O awaited in another function',
			},
			{
				code: dedent /* javascript */ `
					await ctx.storage.get('a');
					void fetch(url);
					ctx.storage.put('a', 1);
				`,
				name: 'I/O that is not awaited at the top level of a module',
			},
			{
				code: dedent /* javascript */ `
					class Store extends DurableObject {
						async run() {
							const item = this.store.get.item();
							await fetch(url);
							this.store.put.item(item);
							const users = this.store.query.users();
							await fetch(url);
							this.store.update.users(users);
						}
					}
				`,
				name: 'calls like those of a `DurableKV` and a `DurableORM`, in a file that imports neither',
			},
			{
				code: dedent /* javascript */ `
					import { DurableKV } from '@nurodev/workers-utils/durable-kv';
					class Store extends DurableObject {
						async run() {
							const users = this.db.query.users();
							await fetch(url);
							this.kv.put.users(users);
						}
					}
				`,
				name: 'a call like that of a `DurableORM`, in a file that imports only `DurableKV`',
			},
			{
				code: dedent /* javascript */ `
					import { DurableORM } from '@nurodev/workers-utils/durable-orm';
					class Store extends DurableObject {
						async run() {
							const item = this.cache.get.item();
							await fetch(url);
							this.orm.create.items(item);
						}
					}
				`,
				name: 'a call like that of a `DurableKV`, in a file that imports only `DurableORM`',
			},
			{
				code: dedent /* javascript */ `
					import { DurableORM } from '@nurodev/workers-utils/durable-orm';
					class Store extends DurableObject {
						async run() {
							const isBlocked = this.orm.migration.isErr();
							await fetch(url);
							this.orm.create.checks({ isBlocked });
						}
					}
				`,
				name: 'a property of a `DurableORM` that does not read',
			},
			{
				code: dedent /* javascript */ `
					class Store extends DurableObject {
						async run() {
							const item = this.ctx.kv.get('item');
							await fetch(url);
							this.ctx.storage.kv.put('item', item);
						}
					}
				`,
				name: 'a `kv` that is not on `storage`',
			},
		],
	},
);
