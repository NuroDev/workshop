import { it } from 'vite-plus/test';

import { noNestedStep } from '#/oxlint/rules/cloudflare/no-nested-step.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/no-nested-step']).toBe('error');
});

ruleTester.run('cloudflare/no-nested-step', noNestedStep, {
	invalid: [
		{
			code: "step.do('charge', async () => { await step.sleep('wait', '1 minute'); });",
			errors: [{ data: { method: 'sleep' }, messageId: 'noNestedStep' }],
			name: 'a sleep inside a step',
		},
		{
			code: "step.do('charge', { timeout: '1 minute' }, async () => { await step.do('load', async () => load()); await step.sleepUntil('wait', date); await step.waitForEvent('paid', { type: 'paid' }); });",
			errors: 3,
			name: 'each other kind of step inside a step with a config',
		},
		{
			code: "step.do('charge', async () => { await Promise.all(items.map(async (item) => step.do(item, async () => load(item)))); });",
			errors: 1,
			name: 'steps in a callback inside a step',
		},
	],
	valid: [
		{
			code: "async function run(event, step) { await step.do('charge', async () => charge()); await step.sleep('wait', '1 minute'); await Promise.all(items.map(async (item) => step.do(item, async () => load(item)))); await Result.tryPromise(() => step.do('load', async () => load())); }",
			name: 'steps next to each other',
		},
		{
			code: "step.do('charge', async (ctx) => { step.name.trim(); other.sleep('wait'); await step.run(); });",
			name: 'a call inside a step that is not a step',
		},
	],
});
