import { it } from 'vite-plus/test';

import { noUnguardedConstructorAlarm } from '#/oxlint/rules/cloudflare/no-unguarded-constructor-alarm.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/no-unguarded-constructor-alarm']).toBe(
		'error',
	);
});

ruleTester.run('cloudflare/no-unguarded-constructor-alarm', noUnguardedConstructorAlarm, {
	invalid: [
		{
			code: 'class Counter extends DurableObject { constructor(ctx, env) { super(ctx, env); ctx.storage.setAlarm(Date.now() + 1_000); } }',
			errors: [{ messageId: 'noUnguardedConstructorAlarm' }],
			name: 'an alarm that the constructor always sets',
		},
		{
			code: 'class Counter extends DurableObject { constructor(ctx, env) { super(ctx, env); void ctx.blockConcurrencyWhile(async () => { await this.ctx.storage.setAlarm(Date.now()); await this.ctx.storage.getAlarm(); }); } }',
			errors: 1,
			name: 'an alarm in a callback, with a check that comes too late',
		},
	],
	valid: [
		{
			code: 'class Counter extends DurableObject { constructor(ctx, env) { super(ctx, env); void ctx.blockConcurrencyWhile(async () => { const alarm = await ctx.storage.getAlarm(); if (alarm === null) await ctx.storage.setAlarm(Date.now()); }); } }',
			name: 'an alarm that the constructor sets only when none is set',
		},
		{
			code: 'class Counter extends DurableObject { start = () => this.ctx.storage.setAlarm(1); async schedule() { await this.ctx.storage.setAlarm(Date.now()); } } storage.setAlarm(Date.now());',
			name: 'an alarm outside a constructor',
		},
	],
});
