import { noIoInBlockConcurrency } from '#/oxlint/rules/cloudflare/durable-objects/no-io-in-block-concurrency.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run(
	'cloudflare/durable-objects/no-io-in-block-concurrency',
	noIoInBlockConcurrency,
	{
		invalid: [
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(async () => {
								this.config = await fetch(url);
							});
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoInBlockConcurrency',
					},
				],
				name: 'a `fetch`',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(async () => {
								await globalThis.fetch(url);
							});
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoInBlockConcurrency',
					},
				],
				name: 'a `fetch` through `globalThis`',
			},
			{
				code: dedent /* javascript */ `
					import { safeFetch } from '@nurodev/workers-utils/fetch';
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(async () => {
								this.config = await safeFetch(url);
							});
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoInBlockConcurrency',
					},
				],
				name: 'a `safeFetch`',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void this.ctx.blockConcurrencyWhile(async () => {
								this.avatar = await this.env.BUCKET.get('avatar');
							});
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoInBlockConcurrency',
					},
				],
				name: 'a call on a binding through `this.env`',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(async () => {
								await env.SERVICE.fetch(request);
							});
						}
					}
				`,
				errors: [
					{
						messageId: 'noIoInBlockConcurrency',
					},
				],
				name: 'a call on a binding through `env`',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(async () => {
								await Promise.all([fetch(a), fetch(b)]);
							});
						}
					}
				`,
				errors: 2,
				name: 'a `fetch` nested in another call',
			},
			{
				code: dedent /* javascript */ `
					async function load(ctx) {
						await ctx.blockConcurrencyWhile(async function () {
							await fetch(url);
						});
					}
				`,
				errors: [
					{
						messageId: 'noIoInBlockConcurrency',
					},
				],
				name: 'a function expression as the callback',
			},
		],
		valid: [
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(async () => {
								this.count = (await ctx.storage.get('count')) ?? 0;
								ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS messages (text TEXT)');
							});
						}
					}
				`,
				name: 'storage calls',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						async send() {
							await fetch(url);
							await this.env.BUCKET.get('avatar');
						}
					}
				`,
				name: 'I/O outside the callback',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(load, fetch(url));
						}
					}
				`,
				name: 'a call in another argument',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(async () => {
								this.client.fetch(url);
								this.region = env.REGION;
								other.env.BUCKET.get('avatar');
							});
						}
					}
				`,
				name: 'a method named `fetch` on another object, and a binding read without a call',
			},
			{
				code: dedent /* javascript */ `
					run(async () => {
						await fetch(url);
					});
				`,
				name: 'a callback of another function',
			},
		],
	},
);
