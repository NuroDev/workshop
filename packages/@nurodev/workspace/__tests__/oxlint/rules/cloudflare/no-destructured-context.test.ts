import { noDestructuredContext } from '#/oxlint/rules/cloudflare/no-destructured-context.ts';
import { dedent, ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/no-destructured-context', noDestructuredContext, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default {
					async fetch(request, env, ctx) {
						const { waitUntil, passThroughOnException } = ctx;
						waitUntil(log(request));
						return new Response('ok');
					},
				};
			`,
			errors: [
				{
					data: { method: 'waitUntil' },
					messageId: 'noDestructuredContext',
				},
				{
					data: { method: 'passThroughOnException' },
					messageId: 'noDestructuredContext',
				},
			],
			name: 'methods destructured in a handler',
		},
		{
			code: dedent /* javascript */ `
				export default {
					async scheduled(controller, env, { waitUntil }) {
						waitUntil(sync(env));
					},
				};
				app.get('/', (c) => {
					let wait;
					({ waitUntil: wait } = c.executionCtx);
					wait(log());
				});
			`,
			errors: [
				{
					data: { method: 'waitUntil' },
					messageId: 'noDestructuredContext',
				},
				{
					data: { method: 'waitUntil' },
					messageId: 'noDestructuredContext',
				},
			],
			name: 'a destructured parameter, and an assignment with a new name',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				import { waitUntil } from 'cloudflare:workers';

				export default {
					async fetch(request, env, ctx) {
						ctx.waitUntil(log(request));
						waitUntil(flush());
						const { props } = ctx;
						const { ['waitUntil']: computed } = ctx;
						const { ...rest } = ctx;
						return new Response(props.name);
					},
				};
			`,
			name: 'a method call, the module export, and other properties',
		},
	],
});
