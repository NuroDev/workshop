import { noBlockConcurrencyOutsideConstructor } from '#/oxlint/rules/cloudflare/durable-objects/no-block-concurrency-outside-constructor.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run(
	'cloudflare/durable-objects/no-block-concurrency-outside-constructor',
	noBlockConcurrencyOutsideConstructor,
	{
		invalid: [
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						async send(text) {
							await this.ctx.blockConcurrencyWhile(async () => {
								this.ctx.storage.sql.exec('INSERT INTO messages (text) VALUES (?)', text);
							});
						}
					}
				`,
				errors: [
					{
						messageId: 'noBlockConcurrencyOutsideConstructor',
					},
				],
				name: 'a call in a method',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						send = async () => {
							await this.ctx.blockConcurrencyWhile(write);
						};
					}
				`,
				errors: [
					{
						messageId: 'noBlockConcurrencyOutsideConstructor',
					},
				],
				name: 'a call in a class field',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						async fetch() {
							queueMicrotask(() => {
								void this.ctx.blockConcurrencyWhile(write);
							});
						}
					}
				`,
				errors: [
					{
						messageId: 'noBlockConcurrencyOutsideConstructor',
					},
				],
				name: 'a call in a callback of a method',
			},
			{
				code: dedent /* javascript */ `
					async function migrate(ctx) {
						await ctx.blockConcurrencyWhile(write);
					}
				`,
				errors: [
					{
						messageId: 'noBlockConcurrencyOutsideConstructor',
					},
				],
				name: 'a call in a function outside a class',
			},
		],
		valid: [
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(async () => {
								await this.migrate();
							});
						}
					}
				`,
				name: 'a call in the constructor',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							queueMicrotask(() => {
								void this.ctx.blockConcurrencyWhile(migrate);
							});
						}
					}
				`,
				name: 'a call in a callback of the constructor',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						async send(text) {
							this.ctx.storage.sql.exec('INSERT INTO messages (text) VALUES (?)', text);
						}
					}
				`,
				name: 'a direct write in a method',
			},
			{
				code: dedent /* javascript */ `
					blockConcurrencyWhile(write);
				`,
				name: 'a function with the same name that is not a method',
			},
		],
	},
);
