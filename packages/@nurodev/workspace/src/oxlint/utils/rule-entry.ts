import type { ESTree } from 'vite-plus/lint/plugins';

const SEVERITIES = new Set(['allow', 'deny', 'error', 'off', 'warn']);

/**
 * Reads the severity a lint config gives a rule, from `'error'` or `['error', options]`.
 */
export function getSeverity(value: ESTree.Node): string | null {
	const severity = value.type === 'ArrayExpression' ? value.elements[0] : value;
	if (severity?.type !== 'Literal' || typeof severity.value !== 'string') {
		return null;
	}

	return SEVERITIES.has(severity.value) ? severity.value : null;
}

/**
 * Tells whether a property is an entry of an object literal assigned to a `rules` key.
 */
export function isRuleEntry(property: ESTree.Node): boolean {
	const owner = property.parent?.parent;
	if (owner?.type !== 'Property' || owner.value !== property.parent || owner.computed) {
		return false;
	}

	const { key } = owner;
	return (
		(key.type === 'Identifier' && key.name === 'rules') ||
		(key.type === 'Literal' && key.value === 'rules')
	);
}
