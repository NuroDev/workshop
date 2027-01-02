import type { ChildNode, Document, Element, ParentNode } from 'domhandler';
import { existsOne, findAll as findAllElements, textContent } from 'domutils';
import { parseDocument } from 'htmlparser2';

import { BASE_URL } from '#/constants.ts';

const ID_SEGMENT = /\/(?<id>\d+)(?:\/|$)/u;

/**
 * Parses the HTML of a page.
 */
export function parsePage(html: string): Document {
	return parseDocument(html);
}

/**
 * Tells whether an element has a class.
 */
export function hasClass(element: Element, name: string): boolean {
	return (element.attribs.class ?? '').split(/\s+/u).includes(name);
}

function createMatcher(selector: string): (element: Element) => boolean {
	const [tag, ...classes] = selector.split('.');
	return (element) =>
		(tag === '' || element.name === tag) &&
		classes.every((name) => hasClass(element, name));
}

/**
 * Finds the elements inside a node, in the order of the page. It skips an element that is
 * inside another one that it finds. So the results never overlap, and a search inside
 * each of them passes each element of the page at most once.
 */
export function findAll(root: ParentNode | undefined, selector: string): Array<Element> {
	const isMatch = createMatcher(selector);
	const matches: Array<Element> = [];
	const pending: Array<ChildNode> = root?.children.toReversed() ?? [];
	for (let node = pending.pop(); node; node = pending.pop()) {
		if ('attribs' in node && isMatch(node)) {
			matches.push(node);
		} else if ('children' in node) {
			for (const child of node.children.toReversed()) {
				pending.push(child);
			}
		}
	}
	return matches;
}

/**
 * Finds the elements inside a node that have no other match inside them, in the order of
 * the page. The check of a match stops at the next match, so the checks never overlap.
 */
export function findInnermost(
	root: ParentNode | undefined,
	selector: string,
): Array<Element> {
	const isMatch = createMatcher(selector);
	return root
		? findAllElements(isMatch, root.children).filter(
				(element) => !existsOne(isMatch, element.children),
			)
		: [];
}

/**
 * Finds the first element inside a node.
 */
export function find(
	root: ParentNode | undefined,
	selector: string,
): Element | undefined {
	return findAll(root, selector).at(0);
}

/**
 * Reads the text of a node, with each run of whitespace as one space.
 */
export function readText(node: ParentNode | undefined): string | null {
	const text = node ? textContent(node).replaceAll(/\s+/gu, ' ').trim() : '';
	return text === '' ? null : text;
}

/**
 * Reads the number that the text of an element starts with, such as 29 from `29%`.
 */
export function readNumber(element: Element | undefined): number | null {
	const number = Number.parseFloat((readText(element) ?? '').replaceAll(',', ''));
	return Number.isNaN(number) ? null : number;
}

/**
 * Reads an attribute that holds a link, and makes the link absolute.
 */
export function readUrl(
	element: Element | undefined,
	attribute: 'href' | 'src',
): string | null {
	const value = element?.attribs[attribute];
	return value ? (URL.parse(value, BASE_URL)?.href ?? null) : null;
}

/**
 * Reads the id in the `href` of an element, such as 14 from `/team/14/t1`.
 */
export function readId(element: Element | undefined): number | null {
	const id = ID_SEGMENT.exec(element?.attribs.href ?? '')?.groups?.id;
	return id === undefined ? null : Number(id);
}

/**
 * Reads the code of the flag inside a node, such as `br` from `flag mod-br`.
 */
export function readFlag(root: ParentNode | undefined): string | null {
	const classes = find(root, 'i.flag')?.attribs.class ?? '';
	return /\bmod-(?<code>\w+)/u.exec(classes)?.groups?.code ?? null;
}
