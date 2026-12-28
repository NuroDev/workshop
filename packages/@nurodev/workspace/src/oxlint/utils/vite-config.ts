import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Finds the object a config file passes to `defineConfig`, directly or as the body of an
 * arrow function.
 *
 * @param program Root node of the config file
 * @returns The config object, or `null` when the file has another shape
 */
export function findConfigObject(
	program: ESTree.Program,
): ESTree.ObjectExpression | null {
	const exported = program.body.find(
		(statement) => statement.type === 'ExportDefaultDeclaration',
	);
	if (
		exported?.type !== 'ExportDefaultDeclaration' ||
		exported.declaration.type !== 'CallExpression'
	) {
		return null;
	}

	const [config] = exported.declaration.arguments;
	if (config?.type === 'ArrowFunctionExpression') {
		return config.body.type === 'ObjectExpression' ? config.body : null;
	}

	return config?.type === 'ObjectExpression' ? config : null;
}

/**
 * Tests whether an expression reads a member of the shared presets, such as `vp.test`.
 *
 * @param node Expression to test
 * @param name Name of the member
 * @returns Whether the expression is `vp.<name>`
 */
export function isPresetMember(node: ESTree.Node, name: string): boolean {
	return (
		node.type === 'MemberExpression' &&
		!node.computed &&
		node.object.type === 'Identifier' &&
		node.object.name === 'vp' &&
		node.property.type === 'Identifier' &&
		node.property.name === name
	);
}

function isValueProperty(
	property: ESTree.ObjectPropertyKind,
): property is ESTree.ObjectProperty {
	return property.type === 'Property' && property.kind === 'init' && !property.method;
}

/**
 * Finds a property of an object literal by its name, written as an identifier or a
 * string.
 *
 * @param object Object literal to search
 * @param name Name of the property
 * @returns The property, or `null` when the object does not set it
 */
export function findProperty(
	object: ESTree.ObjectExpression,
	name: string,
): ESTree.ObjectProperty | null {
	for (const property of object.properties) {
		if (!isValueProperty(property) || property.computed) continue;

		const { key } = property;
		const keyName =
			key.type === 'Identifier' ? key.name : key.type === 'Literal' && key.value;
		if (keyName !== name) continue;

		return property;
	}

	return null;
}
