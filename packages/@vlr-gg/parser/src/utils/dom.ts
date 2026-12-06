import {
	type AnyNode,
	type ChildNode,
	type Document,
	type Element,
	isTag,
	isText,
} from 'domhandler';
import { parseDocument } from 'htmlparser2';

/**
 * Parses an HTML string into a DOM {@link Document}.
 *
 * @param html - The raw HTML string to parse.
 *
 * @returns The parsed {@link Document}.
 */
export function parseHtml(html: string): Document {
	return parseDocument(html);
}

/**
 * Checks if a node matches a simple CSS-like selector.
 *
 * Supports the format `tag.class1.class2#id[attr="val"]`.
 * Does **not** support descendant selectors (spaces), combinators,
 * or pseudo-classes. For parent-child queries, call
 * {@link querySelector} twice instead.
 *
 * @param node - The DOM node to test.
 * @param selector - A simple selector string (for example, `'div.foo#bar[data-id="1"]'`).
 *
 * @returns `true` if the node is an element matching the selector.
 */
function matchesSelector(node: AnyNode, selector: string): boolean {
	if (!isTag(node)) return false;

	// Parse selector: tag.class1.class2#id[attr="val"]
	let remaining = selector;

	// Extract tag name
	const tagMatch = remaining.match(/^(\w+)/);
	const tag = tagMatch?.[1];
	if (tag) remaining = remaining.slice(tag.length);

	// Extract all classes
	const classNames = new Array<string>();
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

/**
 * Finds all descendant elements matching a simple CSS selector.
 *
 * Walks the DOM tree depth-first, collecting every element that
 * matches. See {@link matchesSelector} for supported selector syntax.
 *
 * @param root - The node or document to search within.
 * @param selector - A simple selector string (for example, `'div.foo#bar[data-id="1"]'`).
 *
 * @returns All matching elements in document order.
 */
export function querySelectorAll(
	root: AnyNode | Document,
	selector: string,
): Array<Element> {
	const results = new Array<Element>();

	function walk(node: AnyNode): void {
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

/**
 * Finds the first descendant element matching a simple CSS selector.
 *
 * Walks depth-first and returns as soon as a match is found.
 * See {@link matchesSelector} for supported selector syntax.
 *
 * @param root - The node or document to search within.
 * @param selector - A simple selector string (for example, `'a.match-item'`).
 *
 * @returns The first matching element, or `null` if none is found.
 */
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

/**
 * Gets the concatenated text content of a node and all its descendants.
 *
 * Collects all text nodes depth-first and joins them, then trims
 * leading/trailing whitespace. Returns an empty string for
 * `null`/`undefined` input.
 *
 * @param node - The node to extract text from.
 *
 * @returns The contents of the node as a string.
 */
export function getText(node: AnyNode | null | undefined): string {
	if (!node) return '';

	const parts = new Array<string>();

	function walk(n: AnyNode): void {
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

/**
 * Gets an attribute value from an element.
 *
 * Returns `undefined` if the node is `null`, not an element, or
 * does not have the specified attribute.
 *
 * @param node - The node to read from.
 * @param name - The attribute name (for example, `'href'`, `'data-game-id'`).
 *
 * @returns The resolved attribute or undefined.
 */
export function getAttribute(
	node: AnyNode | null | undefined,
	name: string,
): string | undefined {
	if (!node || !isTag(node)) return undefined;
	return node.attribs[name];
}

/**
 * Checks whether an element's class list contains a class name.
 *
 * Matches whole class names only (`mod-win` does not match
 * `mod-winner`). Returns `false` for `null`/`undefined` input.
 *
 * @param node - The node to check.
 * @param className - The exact class name to look for.
 *
 * @returns `true` if the class is present.
 */
export function hasClass(node: AnyNode | null | undefined, className: string): boolean {
	if (!node) return false;
	const classAttr = getAttribute(node, 'class');
	if (!classAttr) return false;
	return classAttr.split(/\s+/).includes(className);
}

/**
 * Gets the direct children of a node that are elements.
 *
 * Filters out text nodes, comments, and other non-element children.
 *
 * @param node - The parent node or document.
 *
 * @returns An array of direct child {@link Element}s.
 */
export function getChildren(node: AnyNode | Document): Array<Element> {
	if (!('children' in node) || !node.children) return [];
	return (node.children as Array<ChildNode>).filter(isTag);
}

/**
 * Extracts a numeric ID from a VLR.gg URL path.
 *
 * @example
 * ```ts
 * extractIdFromUrl('/123/some-slug'); // 123
 * extractIdFromUrl('/event/456/masters-tokyo'); // 456
 * ```
 *
 * @param url - A URL path containing a `/<id>/` segment.
 *
 * @returns The parsed numeric ID, or `null` if no match is found.
 */
export function extractIdFromUrl(url: string): number | null {
	const match = url.match(/\/(\d+)\//);
	if (!match?.[1]) return null;
	return Number.parseInt(match[1], 10);
}

/**
 * Extracts the slug from a VLR.gg URL path.
 *
 * @example
 * ```ts
 * extractSlugFromUrl('/123/some-slug'); // 'some-slug'
 * extractSlugFromUrl('/456/masters-tokyo/'); // 'masters-tokyo'
 * ```
 *
 * @param url - A URL path containing a `/<id>/<slug>` segment.
 *
 * @returns The slug string, or an empty string if no match is found.
 */
export function extractSlugFromUrl(url: string): string {
	const match = url.match(/\/\d+\/(.+?)(?:\/|$)/);
	return match?.[1] ?? '';
}

/**
 * Parses a float from text, stripping commas and `%` signs.
 *
 * Useful for stat values like `"1,234"` or `"67.8%"`.
 *
 * @param text - The raw text to parse.
 *
 * @returns The parsed number, or `undefined` if the result is `NaN`.
 */
export function parseNumber(text: string): number | undefined {
	const cleaned = text.replace(/[,%]/g, '').trim();
	const num = Number.parseFloat(cleaned);
	return Number.isNaN(num) ? undefined : num;
}

/**
 * Parses an integer from text, stripping commas.
 *
 * Unlike {@link parseNumber}, this uses `parseInt` (base 10) and
 * does not strip `%` signs.
 *
 * @param text - The raw text to parse.
 *
 * @returns The parsed integer, or `undefined` if the result is `NaN`.
 */
export function parseIntSafe(text: string): number | undefined {
	const cleaned = text.replace(/[,]/g, '').trim();
	const num = Number.parseInt(cleaned, 10);
	return Number.isNaN(num) ? undefined : num;
}
