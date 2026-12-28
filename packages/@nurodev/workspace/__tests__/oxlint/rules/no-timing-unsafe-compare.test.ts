import { noTimingUnsafeCompare } from '#/oxlint/rules/no-timing-unsafe-compare.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('no-timing-unsafe-compare', noTimingUnsafeCompare, {
	invalid: [
		{
			code: dedent /* javascript */ `
				if (provided === env.AUTH_TOKEN) allow();
				if (request.headers.get('x-signature') !== expectedSignature) deny();
				if (password == user.password) allow();
				if (header != env.WEBHOOK_SECRET) deny();
				if (key === env.apiKey || key === env.STRIPE_API_KEY) allow();
				if (hmac === computedHmac && digest === body.digest) allow();
				if (input === env.DB_PASSWD) allow();
				if (input === stripeApiKey) allow();
				if (header === \`Bearer \${env.API_TOKEN}\` || token !== -expected) deny();
				class Client {
					#token = load();
					check(input) {
						return input === this.#token;
					}
				}
			`,
			errors: 13,
			name: 'a secret compared with another value',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const equal = await crypto.subtle.timingSafeEqual(providedHash, expectedHash);
				if (token === null || token === undefined) deny();
				if (tokenType === 'Bearer' && password === '') deny();
				if (typeof secret === 'string') use(secret);
				if (signature === \`none\`) deny();
				if (tokenCount === limit || token.length === expected.length) count();
				if (cacheKey === objectKey || tokenizer === other) reuse();
				if (tokens[index] === value || this[secretName] === value) use();
				if (getToken() === value) use();
				if (provided > env.AUTH_TOKEN) sort();
			`,
			name: 'fixed values, other names, and other operators',
		},
	],
});
