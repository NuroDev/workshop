import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

type StaticImport =
	| ESTree.ExportAllDeclaration
	| ESTree.ExportNamedDeclaration
	| ESTree.ImportDeclaration;

function isJsonSpecifier(node: ESTree.Node): boolean {
	return (
		node.type === 'Literal' &&
		typeof node.value === 'string' &&
		node.value.endsWith('.json')
	);
}

export const preferImportAttributes = defineRule({
	create: (context) => {
		const { sourceCode } = context;

		function checkStaticImport(node: StaticImport): void {
			const { source } = node;
			if (source === null || !isJsonSpecifier(source)) return;
			if (node.attributes.length > 0) return;

			context.report({
				fix: (fixer) => {
					const [withKeyword, openBrace] = sourceCode.getTokensAfter(source, 2);
					// The AST gives an empty `with {}` and no clause the same `attributes`.
					return withKeyword?.value === 'with' && openBrace
						? fixer.insertTextAfter(openBrace, ` type: 'json' `)
						: fixer.insertTextAfter(source, ` with { type: 'json' }`);
				},
				messageId: 'preferImportAttributes',
				node: source,
			});
		}

		return {
			ExportAllDeclaration: (node): void => {
				if (node.exportKind !== 'type') checkStaticImport(node);
			},
			ExportNamedDeclaration: (node): void => {
				if (node.exportKind !== 'type') checkStaticImport(node);
			},
			ImportDeclaration: (node): void => {
				if (node.importKind !== 'type') checkStaticImport(node);
			},
			ImportExpression: (node): void => {
				if (node.options !== null || !isJsonSpecifier(node.source)) return;

				context.report({
					fix: (fixer) => {
						// Insert before the closing parenthesis, not after the specifier, which
						// can have its own parentheses or a trailing comma.
						const [, end] = node.range;
						const [comma] = sourceCode.getLastTokens(node, 2);
						return comma?.value === ','
							? fixer.insertTextAfter(comma, ` { with: { type: 'json' } }`)
							: fixer.insertTextBeforeRange(
									[end - 1, end],
									`, { with: { type: 'json' } }`,
								);
					},
					messageId: 'preferImportAttributes',
					node: node.source,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Prefer an import attribute on a JSON import.`,
		},
		fixable: 'code',
		messages: {
			preferImportAttributes: `Add \`with { type: 'json' }\` to this import. Node.js refuses to load JSON without it.`,
		},
		type: 'suggestion',
	},
});
