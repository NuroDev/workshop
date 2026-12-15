import { it } from 'vite-plus/test';

import { noDurableObjectInterval } from '#/oxlint/rules/cloudflare/no-durable-object-interval.ts';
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
	expect(oxlint.rules['nurodev/cloudflare/no-durable-object-interval']).toBe('error');
});

ruleTester.run('cloudflare/no-durable-object-interval', noDurableObjectInterval, {
	invalid: [
		{
			code: 'class Counter extends DurableObject { timer = setInterval(() => {}, 1); start() { globalThis.setInterval(() => {}, 1); } }',
			errors: [
				{ messageId: 'noDurableObjectInterval' },
				{ messageId: 'noDurableObjectInterval' },
			],
			filename,
			name: 'a timer in a Durable Object',
		},
		{
			code: "import { Base } from './base.ts'; export const Counter = class extends Base { start() { setInterval(() => {}, 1); } };",
			errors: 1,
			filename,
			name: 'a timer in a class that inherits from a Durable Object',
		},
	],
	valid: [
		{
			code: 'class Clock { start() { setInterval(() => {}, 1); } } setInterval(() => {}, 1);',
			filename,
			name: 'a timer outside a Durable Object',
		},
		{
			code: 'class Counter extends DurableObject { start() { setTimeout(() => {}, 1); this.clock.setInterval(1); } }',
			filename,
			name: 'another timer, and a method of another object',
		},
	],
});
