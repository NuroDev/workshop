import { noIoOutsideStep } from '#/oxlint/rules/cloudflare/workflows/no-io-outside-step.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/workflows/no-io-outside-step', noIoOutsideStep, {
	invalid: [
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						const user = await this.env.KV.get(event.payload.id);
						await this.env.WELCOME.create({ params: { user } });
						await fetch('https://example.com/hook');
					}
				}
			`,
			errors: [
				{
					data: {
						call: 'this.env.KV.get',
					},
					messageId: 'noIoOutsideStep',
				},
				{
					data: {
						call: 'this.env.WELCOME.create',
					},
					messageId: 'noIoOutsideStep',
				},
				{
					data: {
						call: 'fetch',
					},
					messageId: 'noIoOutsideStep',
				},
			],
			name: 'a binding call, a Workflow started, and a fetch',
		},
		{
			code: dedent /* typescript */ `
				class Signup extends WorkflowEntrypoint<Env, Params> {
					async run(event: WorkflowEvent<Params>, step: WorkflowStep): Promise<void> {
						const user = await this.env.KV.get(event.payload.id);
						await step.do('greet', async () => user);
					}
				}
			`,
			errors: [
				{
					data: {
						call: 'this.env.KV.get',
					},
					messageId: 'noIoOutsideStep',
				},
			],
			filename: 'signup.ts',
			name: 'a generic Workflow',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						const user = await step.do('load user', async () =>
							this.env.KV.get(event.payload.id),
						);
						if (user.admin) {
							await step.do(\`notify \${user.name}\`, async () => fetch(user.hook));
						}
					}
				}
			`,
			name: 'I/O inside steps',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						const load = async () => this.env.KV.get(event.payload.id);
						await step.do('load user', load);
					}
				}
			`,
			name: 'a helper passed to a step',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						console.log('started', Date.now(), new Date());
						return Math.random() > 0.5 ? crypto.randomUUID() : null;
					}
				}
			`,
			name: 'a log, the clock, and randomness, which the `durability` rules report',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async fetch() {
						return fetch('https://example.com');
					}
				}
			`,
			name: 'a method other than `run()`',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkerEntrypoint {
					async run(event, step) {
						await fetch('https://example.com');
					}
				}
			`,
			name: 'a class that is not a Workflow',
		},
	],
});
