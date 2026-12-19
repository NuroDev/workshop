import { requireAwaitStep } from '#/oxlint/rules/cloudflare/workflows/require-await-step.ts';
import { dedent, ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/workflows/require-await-step', requireAwaitStep, {
	invalid: [
		{
			code: dedent /* javascript */ `
				class Sync extends WorkflowEntrypoint {
					async run(event, step) {
						const issues = step.do('fetch issues', async () => fetchIssues());
						return issues;
					}
				}
			`,
			errors: [
				{
					data: { method: 'do' },
					messageId: 'requireAwaitStep',
				},
			],
			name: 'a step assigned without `await`',
		},
		{
			code: dedent /* javascript */ `
				class Sync extends WorkflowEntrypoint {
					async run(event, step) {
						step.sleep('wait', '1 hour');
						void step.waitForEvent('confirm', { type: 'confirmed' });
						step.sleepUntil('wake', Date.parse('2027-01-01')).then(done);
					}
				}
			`,
			errors: [
				{
					data: { method: 'sleep' },
					messageId: 'requireAwaitStep',
				},
				{
					data: { method: 'waitForEvent' },
					messageId: 'requireAwaitStep',
				},
				{
					data: { method: 'sleepUntil' },
					messageId: 'requireAwaitStep',
				},
			],
			name: 'a step as a statement, behind `void`, or chained',
		},
		{
			code: dedent /* javascript */ `
				class Sync extends WorkflowEntrypoint {
					async run(event, step) {
						await Promise.race([step.do('first', first), step.do('second', second)]);
						const steps = [step.do('third', third)];
						await Promise.all(steps);
					}
				}
			`,
			errors: [
				{
					data: { method: 'do' },
					messageId: 'requireAwaitStep',
				},
				{
					data: { method: 'do' },
					messageId: 'requireAwaitStep',
				},
				{
					data: { method: 'do' },
					messageId: 'requireAwaitStep',
				},
			],
			name: 'a step in an array that `Promise.all()` does not take directly',
		},
		{
			code: dedent /* typescript */ `
				class Sync extends WorkflowEntrypoint<Env, Params> {
					async run(event: WorkflowEvent<Params>, step: WorkflowStep): Promise<void> {
						step.do('fetch issues', async () => fetchIssues());
					}
				}
			`,
			errors: [
				{
					data: { method: 'do' },
					messageId: 'requireAwaitStep',
				},
			],
			filename: 'sync.ts',
			name: 'a generic Workflow',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				class Sync extends WorkflowEntrypoint {
					async run(event, step) {
						const issues = await step.do('fetch issues', async () => fetchIssues());
						await step.sleep('wait', '1 hour');
						return step.do('save issues', async () => save(issues));
					}
				}
			`,
			name: 'awaited and returned steps',
		},
		{
			code: dedent /* javascript */ `
				class Sync extends WorkflowEntrypoint {
					async run(event, step) {
						await Promise.all([step.do('first', first), step.do('second', second)]);
						await Promise.allSettled([step.do('third', third)]);
						await Promise.all(event.payload.ids.map((id) => step.do(id, sync)));
					}
				}
			`,
			name: 'steps that `Promise.all()` or `Promise.allSettled()` takes',
		},
		{
			code: dedent /* javascript */ `
				class Sync extends WorkflowEntrypoint {
					async run(event, step) {
						queue.do('fetch issues', fetchIssues);
					}
				}
			`,
			name: 'a method with the same name on another object',
		},
		{
			code: dedent /* javascript */ `
				class Sync extends Base {
					async run(event, step) {
						step.do('fetch issues', fetchIssues);
					}
				}
			`,
			name: 'a class that is not a Workflow',
		},
	],
});
