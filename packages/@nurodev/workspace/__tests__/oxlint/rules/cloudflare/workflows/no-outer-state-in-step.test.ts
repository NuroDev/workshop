import { noOuterStateInStep } from '#/oxlint/rules/cloudflare/workflows/no-outer-state-in-step.ts';
import { dedent, ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/workflows/no-outer-state-in-step', noOuterStateInStep, {
	invalid: [
		{
			code: dedent /* javascript */ `
				class Cats extends WorkflowEntrypoint {
					async run(event, step) {
						const images = [];
						await step.do('get cat', async () => {
							images.push(await this.env.KV.get('cat'));
						});
						await step.sleep('wait', '3 hours');
					}
				}
			`,
			errors: [
				{
					data: { name: 'images' },
					messageId: 'noOuterStateInStep',
				},
			],
			name: 'a push to an array declared in `run()`',
		},
		{
			code: dedent /* javascript */ `
				let total = 0;
				class Cats extends WorkflowEntrypoint {
					async run(event, step) {
						let latest;
						const seen = new Map();
						await step.do('count', async () => {
							total += 1;
							latest = 'cat';
							seen.set('cat', true);
							total++;
						});
					}
				}
			`,
			errors: [
				{
					data: { name: 'total' },
					messageId: 'noOuterStateInStep',
				},
				{
					data: { name: 'latest' },
					messageId: 'noOuterStateInStep',
				},
				{
					data: { name: 'seen' },
					messageId: 'noOuterStateInStep',
				},
				{
					data: { name: 'total' },
					messageId: 'noOuterStateInStep',
				},
			],
			name: 'an assignment, an update, and a `Map` write',
		},
		{
			code: dedent /* javascript */ `
				class Cats extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do('load user', async () => {
							event.payload.user = await this.env.KV.get('user');
							delete event.payload.token;
							this.user = 'cat';
							this.items[0].tags.push('cat');
						});
					}
				}
			`,
			errors: [
				{
					data: { name: 'event' },
					messageId: 'noOuterStateInStep',
				},
				{
					data: { name: 'event' },
					messageId: 'noOuterStateInStep',
				},
				{
					data: { name: 'this' },
					messageId: 'noOuterStateInStep',
				},
				{
					data: { name: 'this' },
					messageId: 'noOuterStateInStep',
				},
			],
			name: 'a change to the event or the instance',
		},
		{
			code: dedent /* javascript */ `
				class Cats extends WorkflowEntrypoint {
					async run(event, step) {
						const names = [];
						await step.do('list cats', async () => {
							const cats = await listCats();
							cats.forEach((cat) => {
								names.push(cat.name);
							});
						});
					}
				}
			`,
			errors: [
				{
					data: { name: 'names' },
					messageId: 'noOuterStateInStep',
				},
			],
			name: 'a change in a callback inside a step',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				class Cats extends WorkflowEntrypoint {
					async run(event, step) {
						const images = await Promise.all([
							step.do('first cat', async () => this.env.KV.get('first')),
							step.do('second cat', async () => this.env.KV.get('second')),
						]);
						return images;
					}
				}
			`,
			name: 'state built from step results',
		},
		{
			code: dedent /* javascript */ `
				class Cats extends WorkflowEntrypoint {
					async run(event, step) {
						const kv = this.env.KV;
						await step.do('clean up', async (context) => {
							const names = [];
							let count = 0;
							for (const cat of await listCats()) {
								names.push(cat.name);
								count++;
							}
							context.attempt = 2;
							await kv.delete('cats');
							await db.update(cats).set({ names });
							return count;
						});
					}
				}
			`,
			name: 'state declared inside the step, and I/O on an outer binding',
		},
		{
			code: dedent /* javascript */ `
				class Cats extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do('count', async () => {
							globalCount++;
							getList().push('cat');
							void 0;
						});
					}
				}
			`,
			name: 'an undeclared global, and a receiver that is a call',
		},
		{
			code: dedent /* javascript */ `
				class Cats extends WorkflowEntrypoint {
					async run(event, step) {
						const images = [];
						images.push('cat');
						const load = async () => {
							images.push('cat');
						};
						await step.do('load', load);
					}
				}
			`,
			name: 'a change outside a step callback',
		},
		{
			code: dedent /* javascript */ `
				class Cats extends Base {
					async run(event, step) {
						const images = [];
						await step.do('get cat', async () => {
							images.push('cat');
						});
					}
				}
			`,
			name: 'a class that is not a Workflow',
		},
	],
});
