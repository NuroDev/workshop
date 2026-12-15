import { it } from 'vite-plus/test';

import { noRelativeAlarmTime } from '#/oxlint/rules/cloudflare/no-relative-alarm-time.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/no-relative-alarm-time']).toBe('error');
});

ruleTester.run('cloudflare/no-relative-alarm-time', noRelativeAlarmTime, {
	invalid: [
		{
			code: 'this.ctx.storage.setAlarm(60_000); storage.setAlarm(60 * 1_000);',
			errors: [
				{ messageId: 'noRelativeAlarmTime' },
				{ messageId: 'noRelativeAlarmTime' },
			],
			name: 'a delay',
		},
		{
			code: 'class Counter { start() { this.ctx.storage.setAlarm(INTERVAL + 1 - 1); } } const SECOND = 1_000; const INTERVAL = (60 * SECOND) / 2;',
			errors: 1,
			name: 'a delay made of constants, which the file declares later',
		},
		{
			code: 'state.storage.setAlarm(1_765_000_000);',
			errors: 1,
			name: 'a time in seconds',
		},
		{
			code: "const MINUTE = 60_000; step.sleepUntil('wait', 5 * MINUTE);",
			errors: [{ messageId: 'noRelativeSleepTime' }],
			name: 'a delay for a Workflow that sleeps until a time',
		},
	],
	valid: [
		{
			code: 'const DELAY = 5_000; storage.setAlarm(Date.now() + 60_000); storage.setAlarm(Date.now() + DELAY); storage.setAlarm(new Date(2030, 1)); storage.setAlarm(1_893_456_000_000);',
			name: 'a time in milliseconds',
		},
		{
			code: "let delay = 5; const { time } = schedule; storage.setAlarm(delay); storage.setAlarm(time); storage.setAlarm(nextRun); storage.setAlarm(2 ** 4); storage.setAlarm('1'); storage.setAlarm();",
			name: 'a value that the file does not show',
		},
		{
			code: 'function a() { const time = 5; return time; } function b() { const time = Date.now(); storage.setAlarm(time); }',
			name: 'a name that two functions declare',
		},
		{
			code: 'clock.setAlarm(5); setAlarm(5); storage.setAlarmCount(5); storage[setAlarm](5);',
			name: 'a method of another object',
		},
		{
			code: "step.sleepUntil('wait', 1_893_456_000_000); step.sleepUntil('wait', dueAt); step.sleepUntil('wait', new Date(2030, 1)); step.sleepUntil(5); step.sleep('wait', 60_000); other.sleepUntil('wait', 5);",
			name: 'a Workflow that sleeps until a time, or for a delay',
		},
	],
});
