import { noNestedStep } from '#/oxlint/rules/cloudflare/workflows/no-nested-step.ts';
import { dedent, ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/workflows/no-nested-step', noNestedStep, {
	invalid: [
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do('outer', async () => {
							await step.do('inner', async () => {});
						});
					}
				}
			`,
			errors: [
				{
					data: { method: 'do' },
					messageId: 'noNestedStep',
				},
			],
			name: 'a step inside a step',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do('send email', async () => {
							await step.sleep('wait', '1 hour');
							await step.sleepUntil('wake', Date.parse('2027-01-01'));
							await step.waitForEvent('confirm', { type: 'confirmed' });
						});
					}
				}
			`,
			errors: [
				{
					data: { method: 'sleep' },
					messageId: 'noNestedStep',
				},
				{
					data: { method: 'sleepUntil' },
					messageId: 'noNestedStep',
				},
				{
					data: { method: 'waitForEvent' },
					messageId: 'noNestedStep',
				},
			],
			name: 'a sleep or an event wait inside a step',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do('notify', async () => {
							await Promise.all(event.payload.ids.map((id) => step.do(id, notify)));
						});
					}
				}
			`,
			errors: [
				{
					data: { method: 'do' },
					messageId: 'noNestedStep',
				},
			],
			name: 'a step in a callback inside a step',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, s) {
						await s.do('outer', { timeout: '5 minutes' }, async function () {
							await s.do('inner', async () => {});
						});
					}
				}
			`,
			errors: [
				{
					data: { method: 'do' },
					messageId: 'noNestedStep',
				},
			],
			name: 'a renamed step parameter and a step config',
		},
		{
			code: dedent /* typescript */ `
				class Signup extends WorkflowEntrypoint<Env, Params> {
					async run(event: WorkflowEvent<Params>, step: WorkflowStep): Promise<void> {
						await step.do('outer', async () => {
							await step.sleep('wait', '1 hour');
						});
					}
				}
			`,
			errors: [
				{
					data: { method: 'sleep' },
					messageId: 'noNestedStep',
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
						const user = await step.do('create user', async () => createUser());
						await step.sleep('wait', '1 hour');
						await step.do('send email', async () => sendEmail(user));
					}
				}
			`,
			name: 'steps one after another',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						await Promise.all([
							step.do('first', async () => first()),
							step.do('second', async () => second()),
						]);
					}
				}
			`,
			name: 'steps in parallel',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						const notify = async (id) => step.do(id, async () => send(id));
						await notify('first');
					}
				}
			`,
			name: 'a step in a function that is not a step callback',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do('outer', async () => {
							await queue.do('inner', async () => {});
						});
					}
				}
			`,
			name: 'a method with the same name on another object',
		},
		{
			code: dedent /* javascript */ `
				class Pipeline extends Base {
					async run(event, step) {
						await step.do('outer', async () => {
							await step.do('inner', async () => {});
						});
					}
				}
			`,
			name: 'a class that is not a Workflow',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async notify(step) {
						await step.do('outer', async () => {
							await step.do('inner', async () => {});
						});
					}
				}
			`,
			name: 'a method other than `run()`',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event) {
						await step.do('outer', async () => {
							await step.do('inner', async () => {});
						});
					}
				}
			`,
			name: 'a `run()` without a step parameter',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, ...[step]) {
						await step.do('outer', async () => {
							await step.do('inner', async () => {});
						});
					}
				}
			`,
			name: 'a step parameter that is not a plain name',
		},
	],
});
