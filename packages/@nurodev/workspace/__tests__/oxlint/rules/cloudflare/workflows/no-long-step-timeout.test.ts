import { noLongStepTimeout } from '#/oxlint/rules/cloudflare/workflows/no-long-step-timeout.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/workflows/no-long-step-timeout', noLongStepTimeout, {
	invalid: [
		{
			code: dedent /* javascript */ `
				class Export extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do('export', { timeout: '1 hour' }, async () => {});
						await step.do('archive', { timeout: '31 minutes' }, async () => {});
						await step.do('report', { timeout: '1.5 days' }, async () => {});
					}
				}
			`,
			errors: [
				{
					messageId: 'noLongStepTimeout',
				},
				{
					messageId: 'noLongStepTimeout',
				},
				{
					messageId: 'noLongStepTimeout',
				},
			],
			name: 'a duration string over 30 minutes',
		},
		{
			code: dedent /* javascript */ `
				class Export extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do(
							'export',
							{ retries: { delay: '1 second', limit: 3 }, timeout: 1_800_001 },
							async () => {},
						);
					}
				}
			`,
			errors: [
				{
					messageId: 'noLongStepTimeout',
				},
			],
			name: 'milliseconds over 30 minutes beside retries',
		},
		{
			code: dedent /* typescript */ `
				class Export extends WorkflowEntrypoint<Env, Params> {
					async run(event: WorkflowEvent<Params>, step: WorkflowStep): Promise<void> {
						await step.do('export', { timeout: '2 weeks' }, async () => {});
					}
				}
			`,
			errors: [
				{
					messageId: 'noLongStepTimeout',
				},
			],
			filename: 'export.ts',
			name: 'a generic Workflow',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				class Export extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do('export', { timeout: '30 minutes' }, async () => {});
						await step.do('archive', { timeout: 1_800_000 }, async () => {});
						await step.do('report', { timeout: '45 seconds' }, async () => {});
						await step.do('notify', async () => {});
					}
				}
			`,
			name: 'timeouts of 30 minutes or less, and no config',
		},
		{
			code: dedent /* javascript */ `
				class Export extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do('a', { timeout: event.payload.timeout }, async () => {});
						await step.do('b', { timeout: 'forever' }, async () => {});
						await step.do('c', { timeout: true }, async () => {});
						await step.do('d', { ['timeout']: '1 hour', retries }, async () => {});
						await step.do('e', { ...defaults }, async () => {});
						await step.do('f', config, async () => {});
					}
				}
			`,
			name: 'a timeout that is not a literal duration',
		},
		{
			code: dedent /* javascript */ `
				class Export extends WorkflowEntrypoint {
					async run(event, step) {
						await step.waitForEvent('approval', { timeout: '7 days', type: 'approved' });
						await step.sleep('wait', '1 year');
						await queue.do('export', { timeout: '1 hour' }, async () => {});
						await notify('export', { timeout: '1 hour' });
					}
				}
			`,
			name: 'a long event wait or sleep, another object, and a plain call',
		},
		{
			code: dedent /* javascript */ `
				class Export extends WorkflowEntrypoint {
					async run(event) {
						await step.do('export', { timeout: '1 hour' }, async () => {});
					}
				}
			`,
			name: 'a `run()` without a step parameter',
		},
	],
});
