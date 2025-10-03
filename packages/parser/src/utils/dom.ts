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
		const parts = selector.split(' ').filter(Boolean);
		let current: Array<Element> = [n as Element];

		for (const part of parts) {
			const next: Array<Element> = [];

			for (const el of current) {
				if (part.startsWith('.')) {
					// Class selector
					const className = part.slice(1);
					next.push(
						...findAll(
							(elem) =>
								elem.type === 'tag' &&
								elem.attribs.class?.split(' ').includes(className),
							el.children || [],
						),
					);
				} else if (part.includes('.')) {
					// Tag with class (e.g., "div.foo")
					const [tag, ...classes] = part.split('.');
					next.push(
						...findAll(
							(elem) =>
								elem.type === 'tag' &&
								elem.name === tag &&
								classes.every((cls) =>
									elem.attribs.class?.split(' ').includes(cls),
								),
							el.children || [],
						),
					);
				} else {
					// Tag selector
					next.push(...getElementsByTagName(part, el.children || [], true));
				}
			}

			current = next;
		}

		results.push(...current);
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

export function clone(element: AnyNode): AnyNode {
	return JSON.parse(JSON.stringify(element));
}

export function removeChildren(element: Element): Element {
	const cloned = clone(element) as Element;
	cloned.children = [];
	return cloned;
}
