import {
	type AnyNode,
	type ChildNode,
	type Document,
	type Element,
	isTag,
	isText,
	type ParentNode,
} from 'domhandler';
import * as htmlparser2 from 'htmlparser2';

/** Parse an HTML string into a Document. */
export function parseHtml(html: string): Document {
	return htmlparser2.parseDocument(html);
}

/** Check if a node matches a CSS-like selector (simple subset). */
function matchesSelector(node: AnyNode, selector: string): boolean {
	if (!isTag(node)) return false;

	// Parse selector: tag.class1.class2#id[attr="val"]
	let remaining = selector;

	// Extract tag name
	const tagMatch = remaining.match(/^(\w+)/);
	const tag = tagMatch?.[1];
	if (tag) remaining = remaining.slice(tag.length);

	// Extract all classes
	const classNames: Array<string> = [];
	for (;;) {
		const classMatch = remaining.match(/^\.([\w-]+)/);
		if (!classMatch) break;
		if (classMatch[1]) classNames.push(classMatch[1]);
		remaining = remaining.slice(classMatch[0].length);
	}

	// Extract ID
	const idMatch = remaining.match(/^#([\w-]+)/);
	const id = idMatch?.[1];
	if (id) remaining = remaining.slice(idMatch[0].length);

	// Extract attribute
	const attrSelectorMatch = remaining.match(/^\[([^\]]+)\]/);
	const attrSelector = attrSelectorMatch?.[1];

	// Match tag
	if (tag && node.tagName !== tag) return false;

	// Match all classes
	if (classNames.length > 0) {
		const nodeClasses = (node.attribs.class || '').split(/\s+/);
		for (const cls of classNames) {
			if (!nodeClasses.includes(cls)) return false;
		}
	}

	// Match ID
	if (id && node.attribs.id !== id) return false;

	// Match attribute
	if (attrSelector) {
		const attrMatch = attrSelector.match(/^([\w-]+)(?:="([^"]*)")?$/);
		if (attrMatch) {
			const [, attrName, attrValue] = attrMatch;
			if (!attrName) return false;
			if (!(attrName in node.attribs)) return false;
			if (attrValue !== undefined && node.attribs[attrName] !== attrValue)
				return false;
		}
	}

	return true;
}

/** Find all descendant elements matching a simple selector. */
export function querySelectorAll(
	root: AnyNode | Document,
	selector: string,
): Array<Element> {
	const results: Array<Element> = [];

	function walk(node: AnyNode) {
		if (matchesSelector(node, selector)) {
			results.push(node as Element);
		}
		if ('children' in node && node.children) {
			for (const child of node.children as Array<ChildNode>) {
				walk(child);
			}
		}
	}

	walk(root);
	return results;
}

/** Find the first descendant element matching a simple selector. */
export function querySelector(
	root: AnyNode | Document,
	selector: string,
): Element | null {
	function walk(node: AnyNode): Element | null {
		if (matchesSelector(node, selector)) {
			return node as Element;
		}
		if ('children' in node && node.children) {
			for (const child of node.children as Array<ChildNode>) {
				const found = walk(child);
				if (found) return found;
			}
		}
		return null;
	}

	return walk(root);
}

/** Get the text content of a node and all its descendants, trimmed. */
export function getText(node: AnyNode | null | undefined): string {
	if (!node) return '';

	const parts: Array<string> = [];

	function walk(n: AnyNode) {
		if (isText(n)) {
			parts.push(n.data);
		}
		if ('children' in n && n.children) {
			for (const child of n.children as Array<ChildNode>) {
				walk(child);
			}
		}
	}

	walk(node);
	return parts.join('').trim();
}

/** Get an attribute value from an element. */
export function getAttribute(
	node: AnyNode | null | undefined,
	name: string,
): string | undefined {
	if (!node || !isTag(node)) return undefined;
	return node.attribs[name];
}

/** Get direct children that are elements. */
export function getChildren(node: AnyNode | Document): Array<Element> {
	if (!('children' in node) || !node.children) return [];
	return (node.children as Array<ChildNode>).filter(isTag);
}

/**
 * Extract a numeric ID from a VLR.gg URL path.
 * e.g. "/123/some-slug" → 123
 */
export function extractIdFromUrl(url: string): number | null {
	const match = url.match(/\/(\d+)\//);
	if (!match?.[1]) return null;
	return Number.parseInt(match[1], 10);
}

/**
 * Extract slug from a VLR.gg URL path.
 * e.g. "/123/some-slug" → "some-slug"
 */
export function extractSlugFromUrl(url: string): string {
	const match = url.match(/\/\d+\/(.+?)(?:\/|$)/);
	return match?.[1] ?? '';
}

/** Parse a number from text, returning undefined if NaN. */
export function parseNumber(text: string): number | undefined {
	const cleaned = text.replace(/[,%]/g, '').trim();
	const num = Number.parseFloat(cleaned);
	return Number.isNaN(num) ? undefined : num;
}

/** Parse an integer from text, returning undefined if NaN. */
export function parseIntSafe(text: string): number | undefined {
	const cleaned = text.replace(/[,]/g, '').trim();
	const num = Number.parseInt(cleaned, 10);
	return Number.isNaN(num) ? undefined : num;
}
