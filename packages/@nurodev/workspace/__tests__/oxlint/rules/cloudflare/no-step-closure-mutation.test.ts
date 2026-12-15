import { it } from 'vite-plus/test';

import { noStepClosureMutation } from '#/oxlint/rules/cloudflare/no-step-closure-mutation.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/no-step-closure-mutation']).toBe('error');
});

ruleTester.run('cloudflare/no-step-closure-mutation', noStepClosureMutation, {
	invalid: [
		{
			code: "async function run(event, step) { const images = []; await step.do('load', async () => { images.push(await load()); }); }",
			errors: [{ data: { name: 'images' }, messageId: 'noStepClosureMutation' }],
			name: 'an item added to an outer array',
		},
		{
			code: "async function run(event, step) { const seen = new Set(); const totals = new Map(); await step.do('count', async () => { seen.add(1); items.forEach((item) => { totals.set(item, 1); }); }); }",
			errors: 2,
			name: 'an entry added to an outer collection, also in a nested callback',
		},
		{
			code: "async function run(event, step) { let user; let count = 0; await step.do('load', async () => { user = await load(); count += 1; count++; }); }",
			errors: 3,
			name: 'a new value for an outer variable',
		},
		{
			code: "async function run(event, step) { const state = {}; await step.do('load', async () => { state.user.name = 'a'; event.payload = {}; this.user = {}; }); }",
			errors: [
				{ data: { name: 'state.user.name' }, messageId: 'noStepClosureMutation' },
				{ data: { name: 'event.payload' }, messageId: 'noStepClosureMutation' },
				{ data: { name: 'this.user' }, messageId: 'noStepClosureMutation' },
			],
			name: 'a property of an outer object, of the event and of the Workflow',
		},
	],
	valid: [
		{
			code: "async function run(event, step) { const images = await step.do('load', async (ctx) => { const list = []; let count = 0; list.push(await load()); count += 1; ctx.seen = true; return list; }); images.push(1); }",
			name: 'a value that the step declares, or that changes between steps',
		},
		{
			code: "async function run(event, step) { const images = []; await step.do('load', async () => { const images = []; images.push(1); }); }",
			name: 'a value that shadows an outer one',
		},
		{
			code: "async function run(event, step) { const cache = this.env.CACHE; const ids = []; await step.do('clear', async () => { await cache.delete('a'); await this.env.CACHE.delete('b'); return ids.map(String).sort(); }); }",
			name: 'a request of a binding, and a read of an outer array',
		},
		{
			code: 'const images = []; function add(image) { images.push(image); }',
			name: 'code outside a Workflow',
		},
	],
});
