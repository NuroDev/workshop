import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const EQUALITY_OPERATORS = new Set(['!=', '!==', '==', '===']);
const SNAKE_SECRET =
	/(?:^|_)(?:api_?key|digest|hmac|passwd|password|secret|signature|token)$/iu;
const CAMEL_SECRET =
	/[\da-z](?:ApiKey|Digest|Hmac|Passwd|Password|Secret|Signature|Token)$/u;

function getName(node: ESTree.Node): string | null {
	if (node.type === 'Identifier') return node.name;
	if (node.type === 'MemberExpression' && !node.computed) return node.property.name;

	return null;
}

function isSecretName(name: string): boolean {
	return SNAKE_SECRET.test(name) || CAMEL_SECRET.test(name);
}

function isFixed(node: ESTree.Node): boolean {
	return (
		node.type === 'Literal' ||
		(node.type === 'TemplateLiteral' && node.expressions.length === 0) ||
		(node.type === 'Identifier' && node.name === 'undefined') ||
		(node.type === 'UnaryExpression' && node.operator === 'typeof')
	);
}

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
