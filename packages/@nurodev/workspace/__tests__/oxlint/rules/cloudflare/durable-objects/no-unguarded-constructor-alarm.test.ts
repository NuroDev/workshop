import { noUnguardedConstructorAlarm } from '#/oxlint/rules/cloudflare/durable-objects/no-unguarded-constructor-alarm.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run(
	'cloudflare/durable-objects/no-unguarded-constructor-alarm',
	noUnguardedConstructorAlarm,
	{
		invalid: [
			{
				code: dedent /* javascript */ `
					class Counter extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							ctx.blockConcurrencyWhile(async () => {
								await ctx.storage.setAlarm(Date.now() + 1_000);
							});
						}
					}
				`,
				errors: [
					{
						messageId: 'noUnguardedConstructorAlarm',
					},
				],
				name: 'an alarm set in the constructor without a check',
			},
			{
				code: dedent /* javascript */ `
					class Counter extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void this.ctx.storage.setAlarm(Date.now() + 1_000);
						}
					}
				`,
				errors: [
					{
						messageId: 'noUnguardedConstructorAlarm',
					},
				],
				name: 'an alarm set through `this.ctx`',
			},
			{
				code: dedent /* javascript */ `
					class Counter extends Base {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.storage.setAlarm(Date.now() + 1_000);
						}
					}
				`,
				errors: [
					{
						messageId: 'noUnguardedConstructorAlarm',
					},
				],
				name: 'a Durable Object that inherits from another class',
			},
			{
				code: dedent /* javascript */ `
					class Counter extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							ctx.blockConcurrencyWhile(async () => {
								await ctx.storage.setAlarm(Date.now() + 1_000);
								await ctx.storage.getAlarm();
							});
						}
					}
				`,
				errors: [
					{
						messageId: 'noUnguardedConstructorAlarm',
					},
				],
				name: 'a check that comes after the alarm is set',
			},
		],
		valid: [
			{
				code: dedent /* javascript */ `
					class Counter extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							ctx.blockConcurrencyWhile(async () => {
								if ((await ctx.storage.getAlarm()) === null) {
									await ctx.storage.setAlarm(Date.now() + 1_000);
								}
							});
						}
					}
				`,
				name: 'an alarm set after a check',
			},
			{
				code: dedent /* javascript */ `
					class Counter extends DurableObject {
						async start() {
							await this.ctx.storage.setAlarm(Date.now() + 1_000);
						}
					}
				`,
				name: 'an alarm set in a method',
			},
			{
				code: dedent /* javascript */ `
					class Counter extends DurableObject {
						async alarm() {
							await this.ctx.storage.setAlarm(Date.now() + 1_000);
						}
					}
				`,
				name: 'an alarm set again in the alarm handler',
			},
			{
				code: dedent /* javascript */ `
					class Scheduler {
						constructor(clock) {
							clock.setAlarm(1_000);
						}
					}
				`,
				name: 'a method of another object with the same name',
			},
			{
				code: dedent /* javascript */ `
					class Counter extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.storage.put('started', true);
						}
					}
				`,
				name: 'another storage call in the constructor',
			},
			{
				code: dedent /* javascript */ `
					export async function schedule(ctx) {
						await ctx.storage.setAlarm(Date.now() + 1_000);
					}
				`,
				name: 'an alarm set outside a class',
			},
		],
	},
);
