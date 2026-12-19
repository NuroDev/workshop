import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const ACCOUNT_API = String.raw`^https://api\.cloudflare\.com/client/v4/accounts/[^/]+/`;

// Endpoints that read or write data a binding reaches directly. Endpoints that manage a
// resource, such as creating a bucket, have no binding and are left out.
const DATA_ENDPOINTS: Array<[product: string, path: RegExp]> = [
	['D1', new RegExp(`${ACCOUNT_API}d1/database/[^/]+/(?:query|raw)(?:[/?]|$)`, 'u')],
	[
		'KV',
		new RegExp(
			`${ACCOUNT_API}storage/kv/namespaces/[^/]+/(?:bulk|keys|values)(?:[/?]|$)`,
			'u',
		),
	],
	['Queues', new RegExp(`${ACCOUNT_API}queues/[^/]+/messages(?:[/?]|$)`, 'u')],
	['R2', new RegExp(`${ACCOUNT_API}r2/buckets/[^/]+/objects(?:[/?]|$)`, 'u')],
	['Workers AI', new RegExp(`${ACCOUNT_API}ai/run(?:[/?]|$)`, 'u')],
];

// Stands in for each value of a template, as one path segment.
const PLACEHOLDER = 'x';

/**
 * Reads the text of a string or template, with a placeholder for each value.
 */
function getText(node: ESTree.Node): string | null {
	if (node.type === 'TemplateLiteral') {
		return node.quasis.map((quasi) => quasi.value.raw).join(PLACEHOLDER);
	}

	return node.type === 'Literal' && typeof node.value === 'string' ? node.value : null;
}

export const preferBinding = defineRule({
	create: (context) => {
		function check(node: ESTree.Node): void {
			const text = getText(node);
			if (text === null) return;

			const match = DATA_ENDPOINTS.find(([, path]) => path.test(text));
			if (match === undefined) return;

			context.report({
				data: { product: match[0] },
				messageId: 'preferBinding',
				node,
			});
		}

		return {
			Literal: check,
			TemplateLiteral: check,
		};
	},
	meta: {
		docs: {
			description: `Disallow a Cloudflare API URL that reads or writes data a binding reaches directly, such as R2 objects or KV values.`,
		},
		messages: {
			preferBinding: `Use a {{ product }} binding instead of the Cloudflare API. A binding runs in the same process, with no network hop and no API token.`,
		},
		type: 'suggestion',
	},
});
