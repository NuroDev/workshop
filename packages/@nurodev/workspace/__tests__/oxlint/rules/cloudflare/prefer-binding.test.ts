import { preferBinding } from '#/oxlint/rules/cloudflare/prefer-binding.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/prefer-binding', preferBinding, {
	invalid: [
		{
			code: dedent /* javascript */ `
				await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${accountId}/r2/buckets/\${bucket}/objects/\${key}\`);
				await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${accountId}/storage/kv/namespaces/\${id}/values/\${key}\`);
				await fetch('https://api.cloudflare.com/client/v4/accounts/abc/storage/kv/namespaces/ns/keys?limit=10');
				await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${accountId}/d1/database/\${id}/query\`, init);
				await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${accountId}/queues/\${id}/messages/batch\`, init);
				await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${accountId}/ai/run/@cf/meta/llama-3-8b-instruct\`, init);
			`,
			errors: [
				{
					data: {
						product: 'R2',
					},
					messageId: 'preferBinding',
				},
				{
					data: {
						product: 'KV',
					},
					messageId: 'preferBinding',
				},
				{
					data: {
						product: 'KV',
					},
					messageId: 'preferBinding',
				},
				{
					data: {
						product: 'D1',
					},
					messageId: 'preferBinding',
				},
				{
					data: {
						product: 'Queues',
					},
					messageId: 'preferBinding',
				},
				{
					data: {
						product: 'Workers AI',
					},
					messageId: 'preferBinding',
				},
			],
			name: 'data endpoints that a binding reaches',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const object = await env.BUCKET.get(key);
				await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${accountId}/r2/buckets\`, init);
				await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${accountId}/d1/database\`, init);
				await fetch(\`https://api.cloudflare.com/client/v4/zones/\${zoneId}/dns_records\`);
				await fetch(\`https://api.cloudflare.com/client/v4/accounts/\${accountId}/storage/kv/namespaces/\${id}/values-export\`);
				await fetch(\`\${API}/accounts/\${accountId}/r2/buckets/\${bucket}/objects/\${key}\`);
				const count = 42;
				const label = 'r2/buckets/objects';
			`,
			name: 'bindings, management endpoints, and other text',
		},
	],
});
