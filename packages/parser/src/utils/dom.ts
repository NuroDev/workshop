import type { AnyNode, Element } from 'domhandler';
import { findAll, getElementsByTagName, textContent } from 'domutils';
import { ElementType, parseDocument } from 'htmlparser2';

/**
 * Parses an HTML string into a DOM document tree.
 *
 * @param html - The HTML string to parse
 * @returns The parsed document object
 *
 * @example
 * ```ts
 * const doc = parseHtml('<div class="foo">Hello</div>');
 * ```
 */
export function parseHtml(html: string) {
	return parseDocument(html);
}

/**
 * Extracts the text content from a node or array of nodes.
 *
 * @param node - The node or nodes to extract text from
 * @returns The trimmed text content
 *
 * @example
 * ```ts
 * const element = querySelector(doc, '.content');
 * const text = getText(element); // "Hello World"
 * ```
 */
export function getText(node: AnyNode | Array<AnyNode>): string {
	return textContent(node).trim();
}

/**
 * Gets the value of an attribute from an element.
 *
 * @param element - The element to get the attribute from
 * @param name - The attribute name
 * @returns The attribute value, or undefined if not found or not a tag element
 *
 * @example
 * ```ts
 * const imgEl = querySelector(doc, 'img');
 * const src = getAttribute(imgEl, 'src'); // "image.png"
 * ```
 */
export function getAttribute(element: AnyNode, name: string): string | undefined {
	if (element.type !== 'tag') return undefined;
	return element.attribs[name];
}

/**
 * Queries for all elements matching a CSS selector.
 *
 * Supports:
 * - Class selectors: `.foo`, `.foo.bar`
 * - Tag selectors: `div`, `a`
 * - Tag with class: `div.foo`
 * - Descendant selectors: `.parent .child`, `div.foo a.bar`
 *
 * @param node - The node or nodes to search within
 * @param selector - The CSS selector string
 * @returns An array of matching elements
 *
 * @example
 * ```ts
 * const doc = parseHtml('<div class="container"><a class="link">Click</a></div>');
 * const links = querySelectorAll(doc, 'a.link'); // [Element]
 * const nested = querySelectorAll(doc, '.container a'); // [Element]
 * ```
 */
export function querySelectorAll(
	node: AnyNode | Array<AnyNode>,
	selector: string,
): Array<Element> {
	const nodes = Array.isArray(node) ? node : [node];
	const results: Array<Element> = [];

	for (const node of nodes) {
		// Handle simple selectors (classes, tags, combinations)
		// For space-separated selectors, we need descendant matching
		const parts = selector.split(' ').filter(Boolean);

		if (parts.length === 1) {
			// Single selector - search within this node
			const part = parts[0];
			const children = node.type === 'tag' ? node.children || [] : [node];

			if (part.includes('.')) {
				// Class selector or tag with class (e.g., ".foo", ".foo.bar", "div.foo")
				const classParts = part.split('.').filter(Boolean);
				const tag = part.startsWith('.') ? null : classParts.shift();
				const classes = classParts;

				results.push(
					...findAll((elem) => {
						if (elem.type !== 'tag') return false;
						if (tag && elem.name !== tag) return false;
						const elemClasses = elem.attribs.class?.split(' ') || [];
						return classes.every((cls) => elemClasses.includes(cls));
					}, children),
				);
			} else {
				// Tag selector
				results.push(...getElementsByTagName(part, children, true));
			}
		} else {
			// Multiple parts - descendant selectors
			// Start with elements matching first part
			let current = querySelectorAll(node, parts[0]);

			// For each subsequent part, find descendants
			for (let i = 1; i < parts.length; i++) {
				const next: Array<Element> = [];
				for (const el of current) {
					next.push(...querySelectorAll(el, parts[i]));
				}
				current = next;
			}

			results.push(...current);
		}
	}

	return results;
}

/**
 * Queries for the first element matching a CSS selector.
 *
 * @param node - The node or nodes to search within
 * @param selector - The CSS selector string
 * @returns The first matching element, or null if not found
 *
 * @example
 * ```ts
 * const doc = parseHtml('<div class="container"><a class="link">Click</a></div>');
 * const link = querySelector(doc, 'a.link'); // Element | null
 * ```
 */
export function querySelector(
	node: AnyNode | Array<AnyNode>,
	selector: string,
): Element | null {
	const results = querySelectorAll(node, selector);
	return results[0] || null;
}

/**
 * Filters an array of elements using a predicate function.
 *
 * @param elements - The array of elements to filter
 * @param predicate - Function to test each element
 * @returns A new array of elements that pass the test
 *
 * @example
 * ```ts
 * const divs = querySelectorAll(doc, 'div');
 * const visible = filter(divs, (el) => !hasClass(el, 'hidden'));
 * ```
 */
export function filter(
	elements: Array<Element>,
	predicate: (el: Element, index: number) => boolean,
): Array<Element> {
	return elements.filter(predicate);
}

/**
 * Gets the element at a specific index in an array.
 *
 * @param elements - The array of elements
 * @param index - The zero-based index
 * @returns The element at the index, or undefined if out of bounds
 *
 * @example
 * ```ts
 * const tds = querySelectorAll(row, 'td');
 * const thirdCell = eq(tds, 2); // Get 3rd cell
 * ```
 */
export function eq(elements: Array<Element>, index: number): Element | undefined {
	return elements[index];
}

/**
 * Gets the first element from an array.
 *
 * @param elements - The array of elements
 * @returns The first element, or undefined if array is empty
 *
 * @example
 * ```ts
 * const divs = querySelectorAll(doc, 'div');
 * const firstDiv = first(divs);
 * ```
 */
export function first([element]: Array<Element>): Element | undefined {
	return element;
}

/**
 * Maps an array of elements to a new array using a callback function.
 *
 * @param elements - The array of elements to map
 * @param callback - Function that produces an element of the new array
 * @returns A new array of mapped values
 *
 * @example
 * ```ts
 * const images = querySelectorAll(doc, 'img');
 * const srcs = map(images, (img) => getAttribute(img, 'src') || '');
 * ```
 */
export function map<T>(
	elements: Array<Element>,
	callback: (el: Element, index: number) => T,
): Array<T> {
	return elements.map(callback);
}

/**
 * Checks if an element has a specific CSS class.
 *
 * @param element - The element to check
 * @param className - The class name to look for
 * @returns True if the element has the class, false otherwise
 *
 * @example
 * ```ts
 * const div = querySelector(doc, 'div');
 * if (hasClass(div, 'active')) {
 *   // Element has 'active' class
 * }
 * ```
 */
export function hasClass(element: AnyNode, className: string): boolean {
	if (element.type !== 'tag') return false;
	return element.attribs.class?.split(' ').includes(className) ?? false;
}

/**
 * Gets all direct child elements (excluding text nodes) of an element.
 *
 * @param element - The element to get children from
 * @returns An array of child elements
 *
 * @example
 * ```ts
 * const ul = querySelector(doc, 'ul');
 * const listItems = getChildren(ul); // All <li> elements
 * ```
 */
export function getChildren(element: AnyNode): Array<Element> {
	if (element.type !== 'tag') return [];
	return (element.children || []).filter(
		(child): child is Element => child.type === 'tag',
	);
}

/**
 * Creates a copy of an element with only direct text content (no child elements).
 * Useful for extracting text while ignoring nested tags.
 *
 * @param element - The element to copy
 * @returns A new element containing only direct text children
 *
 * @example
 * ```ts
 * // HTML: <div>Price: $100<span>extra</span></div>
 * const div = querySelector(doc, 'div');
 * const textOnly = removeChildren(div);
 * getText(textOnly); // "Price: $100" (without "extra")
 * ```
 */
export function removeChildren(element: Element): Element {
	// Create a shallow copy without children to get only direct text content
	return {
		attribs: { ...element.attribs },
		children: (element.children || []).filter((child) => child.type === 'text'),
		name: element.name,
		next: null,
		parent: null,
		prev: null,
		type: ElementType.Tag,
	} as Element;
}
