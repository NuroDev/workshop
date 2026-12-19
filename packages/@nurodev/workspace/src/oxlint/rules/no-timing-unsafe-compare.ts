import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const EQUALITY_OPERATORS = new Set(['!=', '!==', '==', '===']);
// A name whose last word is a secret, in snake case or as a whole, such as `AUTH_TOKEN`.
const SNAKE_SECRET =
	/(?:^|_)(?:api_?key|digest|hmac|passwd|password|secret|signature|token)$/iu;
// A camelCase name whose last word is a secret, such as `authToken` or `stripeApiKey`.
const CAMEL_SECRET =
	/[\da-z](?:ApiKey|Digest|Hmac|Passwd|Password|Secret|Signature|Token)$/u;

/**
 * Reads the name of a value, such as `token` for `token` or `AUTH_TOKEN` for
 * `env.AUTH_TOKEN`.
 */
function getName(node: ESTree.Node): string | null {
	if (node.type === 'Identifier') return node.name;
	if (node.type === 'MemberExpression' && !node.computed) return node.property.name;

	return null;
}

/**
 * Tells whether a name reads as a secret, because its last word is one, such as
 * `authToken`, `AUTH_TOKEN` or `stripeApiKey`.
 */
function isSecretName(name: string): boolean {
	return SNAKE_SECRET.test(name) || CAMEL_SECRET.test(name);
}

/**
 * Tells whether a value is fixed, so comparing with it leaks nothing about a secret: a
 * literal, a template without values, `undefined`, or a `typeof` check.
 */
function isFixed(node: ESTree.Node): boolean {
	return (
		node.type === 'Literal' ||
		(node.type === 'TemplateLiteral' && node.expressions.length === 0) ||
		(node.type === 'Identifier' && node.name === 'undefined') ||
		(node.type === 'UnaryExpression' && node.operator === 'typeof')
	);
}

/**
 * Tells whether a value holds a secret: a name that reads as one, or a template with one
 * inside, such as `` `Bearer ${env.API_TOKEN}` ``.
 */
function isSecret(node: ESTree.Node): boolean {
	if (node.type === 'TemplateLiteral') return node.expressions.some(isSecret);

	const name = getName(node);
	return name !== null && isSecretName(name);
}

export const noTimingUnsafeCompare = defineRule({
	create: (context) => ({
		BinaryExpression: (node): void => {
			const { left, operator, right } = node;
			if (!EQUALITY_OPERATORS.has(operator)) return;
			if (!isSecret(left) && !isSecret(right)) return;
			if (isFixed(left) || isFixed(right)) return;

			context.report({
				messageId: 'noTimingUnsafeCompare',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow comparing a secret with \`===\` or \`!==\`, because the time the comparison takes leaks how much of the secret matched.`,
		},
		messages: {
			noTimingUnsafeCompare: `Compare secrets in constant time. Hash both values with \`crypto.subtle.digest('SHA-256', ...)\`, then compare the digests with \`crypto.subtle.timingSafeEqual()\`.`,
		},
		type: 'problem',
	},
});
