import { it } from 'vite-plus/test';

import { noNondeterministicWorkflow } from '#/oxlint/rules/cloudflare/no-nondeterministic-workflow.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/no-nondeterministic-workflow']).toBe('error');
});

ruleTester.run('cloudflare/no-nondeterministic-workflow', noNondeterministicWorkflow, {
	invalid: [
		{
			code: "class Order extends WorkflowEntrypoint { async run(event, step) { if (Math.random() > 0.5) { await step.sleep('wait', '1 hour'); } } }",
			errors: [
				{
					data: { call: 'Math.random()' },
					messageId: 'noNondeterministicWorkflow',
				},
			],
			name: 'a condition on a random number',
		},
		{
			code: 'class Order extends WorkflowEntrypoint { async run(event, step) { await step.do(`charge at ${Date.now()}`, async () => charge()); } }',
			errors: 1,
			name: 'a time in the name of a step',
		},
		{
			code: 'async function track(match: Match, step: WorkflowStep) { const id = crypto.randomUUID(); const now = new Date(); } const poll = async ({ step }) => { await step.sleep(name, delay); performance.now(); globalThis.crypto.getRandomValues(bytes); };',
			errors: 4,
			filename: 'order.ts',
			name: 'a helper that takes the step',
		},
		{
			code: 'class Order extends WorkflowEntrypoint { async run(event: Event, step: WorkflowStep) { const ids = event.payload.items.map(() => crypto.randomUUID()); await charge(step, ids); } }',
			errors: 1,
			filename: 'order.ts',
			name: 'a callback outside the steps',
		},
	],
	valid: [
		{
			code: "class Order extends WorkflowEntrypoint { async run(event, step) { const now = await step.do('read the clock', async () => Date.now()); const ids = await step.do('create ids', { timeout: '1 minute' }, async () => items.map(() => crypto.randomUUID())); } }",
			name: 'a call inside a step',
		},
		{
			code: "class Order extends WorkflowEntrypoint { async run(event, step) { await step.do('charge', { retries: { delay: () => Math.random() * 1_000, limit: 3 } }, async () => charge()); } }",
			name: 'a retry delay, which the Workflow computes for each retry',
		},
		{
			code: 'class Order extends WorkflowEntrypoint { async run(event, step) { const due = new Date(event.payload.dueAt); Math.max(1, 2); clock.now(); } }',
			name: 'a call that returns the same value each time',
		},
		{
			code: 'const start = Date.now(); function createId() { return crypto.randomUUID(); } export default { fetch: () => new Response(Math.random()) };',
			name: 'code outside a Workflow',
		},
		{
			code: 'const keyed = steps.map((step) => ({ id: crypto.randomUUID(), title: step.title })); function renderStep({ step }: Props) { return Date.now() - step.startedAt; } function startStep(step: WizardStep) { step.start(new Date()); }',
			filename: 'wizard.ts',
			name: 'a `step` that is not the one of a Workflow',
		},
		{
			code: "async function run(event, step) { await step.do('charge', async () => charge()); } const ids = steps.map((step) => crypto.randomUUID());",
			name: 'another `step` in the file of a Workflow',
		},
	],
});
