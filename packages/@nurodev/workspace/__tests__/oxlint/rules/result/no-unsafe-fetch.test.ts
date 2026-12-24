import { noUnsafeFetch } from '#/oxlint/rules/result/no-unsafe-fetch.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('result/no-unsafe-fetch', noUnsafeFetch, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const response = await fetch(url);
			`,
			errors: [
				{
					messageId: 'noUnsafeFetch',
				},
			],
			name: 'a bare `fetch`',
		},
		{
			code: dedent /* javascript */ `
				const pending = fetch(url, {
					method: 'POST',
				}).then((response) => response.json());
			`,
			errors: 1,
			name: 'a `fetch` chained with `then`',
		},
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const body = await Result.tryPromise(() => load()).then(() => fetch(url));
			`,
			errors: 1,
			name: 'a `fetch` in a callback that is not the `try` callback',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const response = await Result.tryPromise(() => fetch(url));
			`,
			name: 'a `fetch` inside `Result.tryPromise`',
		},
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const response = await Result.tryPromise({
					catch: (cause) => cause,
					try: async () => fetch(url),
				});
			`,
			name: 'a `fetch` inside the `try` option of `Result.tryPromise`',
		},
		{
			code: dedent /* javascript */ `
				const response = await env.SERVICE.fetch(request);
			`,
			name: 'a `fetch` method of a binding',
		},
		{
			code: dedent /* javascript */ `
				export default {
					async fetch(request) {
						return new Response('ok');
					},
				};
			`,
			name: 'a `fetch` handler',
		},
	],
});
