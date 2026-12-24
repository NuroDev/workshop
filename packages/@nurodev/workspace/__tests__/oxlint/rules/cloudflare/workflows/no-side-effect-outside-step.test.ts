import { noSideEffectOutsideStep } from '#/oxlint/rules/cloudflare/workflows/no-side-effect-outside-step.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run(
	'cloudflare/workflows/no-side-effect-outside-step',
	noSideEffectOutsideStep,
	{
		invalid: [
			{
				code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						const id = crypto.randomUUID();
						const bytes = crypto.getRandomValues(new Uint8Array(8));
						if (Math.random() > 0.5) {
							await step.do('maybe', async () => {});
						}
						console.log('started', id, bytes);
					}
				}
			`,
				errors: [
					{
						data: {
							call: 'crypto.randomUUID',
						},
						messageId: 'noSideEffectOutsideStep',
					},
					{
						data: {
							call: 'crypto.getRandomValues',
						},
						messageId: 'noSideEffectOutsideStep',
					},
					{
						data: {
							call: 'Math.random',
						},
						messageId: 'noSideEffectOutsideStep',
					},
					{
						data: {
							call: 'console.log',
						},
						messageId: 'noSideEffectOutsideStep',
					},
				],
				name: 'randomness and a log',
			},
			{
				code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do(\`run at \${Date.now()}\`, async () => {});
						const started = new Date();
						return started;
					}
				}
			`,
				errors: [
					{
						data: {
							call: 'Date.now',
						},
						messageId: 'noSideEffectOutsideStep',
					},
					{
						data: {
							call: 'new Date',
						},
						messageId: 'noSideEffectOutsideStep',
					},
				],
				name: 'the clock, in a step name or a value',
			},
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
						messageId: 'noSideEffectOutsideStep',
					},
					{
						data: {
							call: 'this.env.WELCOME.create',
						},
						messageId: 'noSideEffectOutsideStep',
					},
					{
						data: {
							call: 'fetch',
						},
						messageId: 'noSideEffectOutsideStep',
					},
				],
				name: 'a binding call, a Workflow started, and a fetch',
			},
			{
				code: dedent /* typescript */ `
				class Signup extends WorkflowEntrypoint<Env, Params> {
					async run(event: WorkflowEvent<Params>, step: WorkflowStep): Promise<void> {
						const id = crypto.randomUUID();
						await step.do(id, async () => {});
					}
				}
			`,
				errors: [
					{
						data: {
							call: 'crypto.randomUUID',
						},
						messageId: 'noSideEffectOutsideStep',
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
						const id = await step.do('create id', async () => crypto.randomUUID());
						const user = await step.do('load user', async () => {
							console.log('loading', id);
							return this.env.KV.get(event.payload.id);
						});
						if (user.admin) {
							await step.do(\`notify \${user.name}\`, async () => fetch(user.hook));
						}
					}
				}
			`,
				name: 'side effects inside steps',
			},
			{
				code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						const load = async () => this.env.KV.get(event.payload.id);
						await step.do('load user', load);
						const created = new Date(event.timestamp);
						return Math.max(created.getTime(), 0);
					}
				}
			`,
				name: 'a helper passed to a step, a fixed date, and a pure `Math` call',
			},
			{
				code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async fetch() {
						console.log(Date.now(), new Date());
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
						console.log(Math.random());
						logger[level]('started');
						new Event('started');
						new globalThis.Date();
					}
				}
			`,
				name: 'a class that is not a Workflow',
			},
		],
	},
);
