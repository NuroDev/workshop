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
		],
	},
);
