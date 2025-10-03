import type { AnyNode, Element } from 'domhandler';
import { findAll, getElementsByTagName, textContent } from 'domutils';
import { parseDocument } from 'htmlparser2';

export function parseHtml(html: string) {
	return parseDocument(html);
}

export function getText(node: AnyNode | Array<AnyNode>): string {
	return textContent(node).trim();
}

export function getAttribute(element: AnyNode, name: string): string | undefined {
	if (element.type !== 'tag') return undefined;
	return element.attribs[name];
}

export function querySelectorAll(
	node: AnyNode | Array<AnyNode>,
	selector: string,
): Array<Element> {
	const nodes = Array.isArray(node) ? node : [node];
	const results: Array<Element> = [];

	for (const n of nodes) {
		// Handle simple selectors (classes, tags, combinations)
		// For space-separated selectors, we need descendant matching
		const parts = selector.split(' ').filter(Boolean);

		if (parts.length === 1) {
			// Single selector - search within this node
			const part = parts[0];
			const children = n.type === 'tag' ? n.children || [] : [n];

			if (part.includes('.')) {
				// Class selector or tag with class (e.g., ".foo", ".foo.bar", "div.foo")
				const classParts = part.split('.').filter(Boolean);
				const tag = part.startsWith('.') ? null : classParts.shift();
				const classes = classParts;

				results.push(
					...findAll(
						(elem) => {
							if (elem.type !== 'tag') return false;
							if (tag && elem.name !== tag) return false;
							const elemClasses = elem.attribs.class?.split(' ') || [];
							return classes.every((cls) => elemClasses.includes(cls));
						},
						children,
						true,
					),
				);
			} else {
				// Tag selector
				results.push(...getElementsByTagName(part, children, true));
			}
		} else {
			// Multiple parts - descendant selectors
			// Start with elements matching first part
			let current = querySelectorAll(n, parts[0]);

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

export function querySelector(
	node: AnyNode | Array<AnyNode>,
	selector: string,
): Element | null {
	const results = querySelectorAll(node, selector);
	return results[0] || null;
}

export function filter(
	elements: Array<Element>,
	predicate: (el: Element, index: number) => boolean,
): Array<Element> {
	return elements.filter(predicate);
}

export function eq(elements: Array<Element>, index: number): Element | undefined {
	return elements[index];
}

export function first(elements: Array<Element>): Element | undefined {
	return elements[0];
}

export function map<T>(
	elements: Array<Element>,
	callback: (el: Element, index: number) => T,
): Array<T> {
	return elements.map(callback);
}

export function hasClass(element: AnyNode, className: string): boolean {
	if (element.type !== 'tag') return false;
	return element.attribs.class?.split(' ').includes(className) ?? false;
}

export function getChildren(element: AnyNode): Array<Element> {
	if (element.type !== 'tag') return [];
	return (element.children || []).filter(
		(child): child is Element => child.type === 'tag',
	);
}

export function removeChildren(element: Element): Element {
	// Create a shallow copy without children to get only direct text content
	const copy: Element = {
		type: 'tag',
		name: element.name,
		attribs: { ...element.attribs },
		children: (element.children || []).filter((child) => child.type === 'text'),
		parent: null,
		prev: null,
		next: null,
	};
	return copy;
}
