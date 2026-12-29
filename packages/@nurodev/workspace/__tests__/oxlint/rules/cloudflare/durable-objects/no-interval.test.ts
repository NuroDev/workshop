import { noInterval } from '#/oxlint/rules/cloudflare/durable-objects/no-interval.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/durable-objects/no-interval', noInterval, {
	invalid: [
		{
			code: dedent /* javascript */ `
				class Counter extends DurableObject {
					constructor(ctx, env) {
						super(ctx, env);
						setInterval(() => this.tick(), 1_000);
					}
				}
			`,
			errors: [
				{
					messageId: 'noInterval',
				},
			],
			name: 'a timer in the constructor',
		},
		{
			code: dedent /* javascript */ `
				class Counter extends DurableObject {
					async fetch() {
						this.timer = globalThis.setInterval(() => this.tick(), 1_000);
					}
				}
			`,
			errors: [
				{
					messageId: 'noInterval',
				},
			],
			name: 'a timer started through `globalThis`',
		},
		{
			code: dedent /* javascript */ `
				class Counter extends DurableObject {
					start() {
						queueMicrotask(() => {
							setInterval(tick, 1_000);
						});
					}
				}
			`,
			errors: [
				{
					messageId: 'noInterval',
				},
			],
			name: 'a timer in a callback of a method',
		},
		{
			code: dedent /* javascript */ `
				function createCounter() {
					return class extends DurableObject {
						start() {
							setInterval(tick, 1_000);
						}
					};
				}
			`,
			errors: [
				{
					messageId: 'noInterval',
				},
			],
			name: 'a timer in a class expression',
		},
		{
			code: dedent /* typescript */ `
				class Counter<E> extends DurableObject<E> {
					start(): void {
						setInterval(tick, 1_000);
					}
				}
			`,
			errors: [
				{
					messageId: 'noInterval',
				},
			],
			filename: 'counter.ts',
			name: 'a timer in a generic Durable Object',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				class Counter extends DurableObject {
					async start() {
						await this.ctx.storage.setAlarm(Date.now() + 1_000);
					}
				}
			`,
			name: 'an alarm',
		},
		{
			code: dedent /* javascript */ `
				class Counter extends DurableObject {
					start() {
						setTimeout(tick, 1_000);
					}
				}
			`,
			name: 'a timeout',
		},
		{
			code: dedent /* javascript */ `
				function createClient() {
					const heartbeat = setInterval(beat, 1_000);
					return () => clearInterval(heartbeat);
				}
			`,
			name: 'a timer outside a class',
		},
		{
			code: dedent /* javascript */ `
				class Poller extends EventTarget {
					start() {
						setInterval(tick, 1_000);
					}
				}
			`,
			name: 'a timer in a class that is not a Durable Object',
		},
		{
			code: dedent /* javascript */ `
				class Counter extends DurableObject {
					start() {
						this.clock.setInterval(tick, 1_000);
					}
				}
			`,
			name: 'a method of another object with the same name',
		},
	],
});
