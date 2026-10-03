/**
 * @see https://github.com/bombshell-dev/tools/blob/b0e4a9fbcc1989c9005e5e2ce186f184633f725d/rules/plugin.js
 */

/** @type {import('vite-plus/lint/plugins').Plugin} */
const plugin = {
	meta: {
		name: 'bombshell-dev',
	},
	rules: {
		/**
		 * Require JSDoc comments on exported functions and classes.
		 *
		 * Public APIs should have JSDoc documentation. Internal/unexported
		 * functions are not flagged.
		 */
		'require-export-jsdoc': {
			create(context) {
				function hasJSDoc(node) {
					const src = context.sourceCode.text;
					let idx = node.start - 1;
					// Walk backwards past whitespace
					while (
						idx >= 0 &&
						(src[idx] === ' ' ||
							src[idx] === '\t' ||
							src[idx] === '\n' ||
							src[idx] === '\r')
					) {
						idx--;
					}
					// Check if preceding non-whitespace ends with */
					if (idx >= 1 && src[idx] === '/' && src[idx - 1] === '*') {
						// Find the opening /**
						const closeIdx = idx;
						const openIdx = src.lastIndexOf('/**', closeIdx);
						if (openIdx !== -1 && openIdx < closeIdx) {
							return true;
						}
					}
					return false;
				}

				function isExported(node) {
					const parent = node.parent;
					if (!parent) return false;
					return (
						parent.type === 'ExportNamedDeclaration' ||
						parent.type === 'ExportDefaultDeclaration'
					);
				}

				function check(node) {
					const target = isExported(node) ? node.parent : null;
					if (!target) return;
					if (!hasJSDoc(target)) {
						context.report({
							message:
								'Exported functions and classes should have a JSDoc comment.',
							node,
						});
					}
				}

				return {
					ClassDeclaration: check,
					FunctionDeclaration: check,
				};
			},
		},
	},
};

export default plugin;
