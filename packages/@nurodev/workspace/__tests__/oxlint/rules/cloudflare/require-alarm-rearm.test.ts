import { it } from 'vite-plus/test';

import { requireAlarmRearm } from '#/oxlint/rules/cloudflare/require-alarm-rearm.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/require-alarm-rearm']).toBe('error');
});

ruleTester.run('cloudflare/require-alarm-rearm', requireAlarmRearm, {
	invalid: [
		{
			code: 'class Poller extends DurableObject { async alarm() { if (!this.socket) return; await this.poll(); await this.ctx.storage.setAlarm(Date.now() + 1_000); } }',
			errors: [{ messageId: 'requireAlarmRearm' }],
			name: 'an early return before the next alarm',
		},
		{
			code: 'class Poller extends DurableObject { async alarm() { if (!this.socket) { return; } await this.schedule(); } async schedule() { await this.ctx.storage.setAlarm(Date.now() + 1_000); } }',
			errors: 1,
			name: 'an early return when another method sets the next alarm',
		},
		{
			code: 'class Poller extends DurableObject { async alarm() { if (this.isDone) { await this.ctx.storage.deleteAlarm(); return; } if (this.isPaused) return; switch (this.kind) { case 1: return; default: await this.ctx.storage.setAlarm(1); } } }',
			errors: 2,
			name: 'a return after a branch that decides only for itself',
		},
	],
	valid: [
		{
			code: 'class Poller extends DurableObject { async alarm() { if (this.isDone) { await this.ctx.storage.deleteAlarm(); return; } if (this.isGone) { await this.ctx.storage.deleteAll(); return; } return this.ctx.storage.setAlarm(Date.now() + 1_000); } }',
			name: 'a decision about the alarm before each return',
		},
		{
			code: 'class Poller extends DurableObject { async alarm() { await this.ctx.storage.setAlarm(Date.now() + 1_000); if (!this.socket) return; for (const job of this.jobs) { if (job.isLast) { return; } } } }',
			name: 'the next alarm set before the work',
		},
		{
			code: 'class Poller extends DurableObject { async alarm() { if (!this.socket) { if (this.isEnabled) await this.connect(); return; } await this.ctx.storage.setAlarm(1); } async connect() { await this.retry(); } async retry() { await this.connect(); await this.ctx.storage.setAlarm(1); } }',
			name: 'a return after a method that can set the alarm',
		},
		{
			code: 'class Once extends DurableObject { async alarm() { if (!this.job) return; await this.run(); } async start() { if (this.job) return; await this.ctx.storage.setAlarm(1); } }',
			name: 'an alarm that does not repeat',
		},
		{
			code: 'class Poller extends DurableObject { async alarm() { const due = this.jobs.filter((job) => { return job.isDue; }); await this.run(due); await this.ctx.storage.setAlarm(1); } static alarm() { return; } [name]() { this.run(); } } function alarm() { return; } const clock = { alarm() { return; } }; this.run(); storage.setAlarm(1);',
			name: 'a return of another function',
		},
	],
});
