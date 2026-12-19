import { requireAlarmHandler } from '#/oxlint/rules/cloudflare/durable-objects/require-alarm-handler.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/durable-objects/require-alarm-handler', requireAlarmHandler, {
	invalid: [
		{
			code: /* javascript */ `class Session extends DurableObject { async start() { await this.ctx.storage.setAlarm(Date.now() + 1_000); } }`,
			errors: [{ messageId: 'requireAlarmHandler' }],
			name: 'an alarm with no handler',
		},
		{
			code: /* javascript */ `class Session extends DurableObject { async start() { await this.ctx.storage.setAlarm(a); } async renew() { await this.ctx.storage.setAlarm(b); } static alarm() {} }`,
			errors: 1,
			name: 'one report for each class, where a static `alarm` does not count',
		},
		{
			code: /* typescript */ `const Session = class extends DurableObject<Env> { start(): void { void this.ctx.storage.setAlarm(Date.now()); } };`,
			errors: [{ messageId: 'requireAlarmHandler' }],
			filename: 'session.ts',
			name: 'a generic class expression',
		},
	],
	valid: [
		{
			code: /* javascript */ `class Session extends DurableObject { async start() { await this.ctx.storage.setAlarm(Date.now()); } async alarm() {} }`,
			name: 'an `alarm` method',
		},
		{
			code: /* javascript */ `class Session extends DurableObject { alarm = async () => {}; start() { void this.ctx.storage.setAlarm(Date.now()); } }`,
			name: 'an `alarm` class field',
		},
		{
			code: /* javascript */ `class Session extends BaseSession { start() { void this.ctx.storage.setAlarm(Date.now()); } }\nclass Plain { start() { void this.ctx.storage.setAlarm(Date.now()); } }`,
			name: 'a class that may inherit `alarm`, and a class without a parent',
		},
		{
			code: /* javascript */ `async function schedule(ctx) { await ctx.storage.setAlarm(Date.now()); }\nclass Session extends DurableObject { start() { void this.ctx.storage.getAlarm(); void this.alarms.setAlarm(1); } ['alarm']() {} }`,
			name: 'an alarm set outside a class, and calls that set no alarm',
		},
	],
});
