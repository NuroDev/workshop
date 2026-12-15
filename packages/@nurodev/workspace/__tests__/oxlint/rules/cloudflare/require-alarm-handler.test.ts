import { it } from 'vite-plus/test';

import { requireAlarmHandler } from '#/oxlint/rules/cloudflare/require-alarm-handler.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'src/base.ts': `
		import { DurableObject } from 'cloudflare:workers';

		export class Base extends DurableObject {}
		export class Scheduler extends Base {
			async alarm() {}
		}
	`,
});
const filename = resolveFixture('src/index.ts');

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/require-alarm-handler']).toBe('error');
});

ruleTester.run('cloudflare/require-alarm-handler', requireAlarmHandler, {
	invalid: [
		{
			code: 'class Counter extends DurableObject { start() { this.ctx.storage.setAlarm(1); } restart() { this.ctx.storage.setAlarm(1); } }',
			errors: [{ messageId: 'requireAlarmHandler' }],
			filename,
			name: 'a class without the method, once',
		},
		{
			code: "import { Base } from './base.ts'; export class Counter extends Base { start() { this.ctx.storage.setAlarm(1); } }",
			errors: 1,
			filename,
			name: 'a class that inherits from a Durable Object without the method',
		},
	],
	valid: [
		{
			code: 'class Counter extends DurableObject { start() { this.ctx.storage.setAlarm(1); } async alarm() {} }',
			filename,
			name: 'a class with the method',
		},
		{
			code: "import { Scheduler } from './base.ts'; export class Counter extends Scheduler { start() { this.ctx.storage.setAlarm(1); } }",
			filename,
			name: 'a class that inherits the method',
		},
		{
			code: 'abstract class Counter extends DurableObject { start() { this.ctx.storage.setAlarm(1); } }',
			filename,
			name: 'an abstract class, which leaves the method to its subclasses',
		},
		{
			code: 'class Counter extends Agent { start() { this.ctx.storage.setAlarm(1); } } class Clock { start() { this.storage.setAlarm(1); } } storage.setAlarm(1); class Idle extends DurableObject {}',
			filename,
			name: 'a class that is not known to be a Durable Object, and one without an alarm',
		},
	],
});
