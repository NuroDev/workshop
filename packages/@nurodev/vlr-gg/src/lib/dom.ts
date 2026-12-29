import type { Document, Element, ParentNode } from 'domhandler';
import { findAll as findAllElements, textContent } from 'domutils';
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
 * Finds every element inside a node, in the order of the page.
 */
export function findAll(root: ParentNode | undefined, selector: string): Array<Element> {
	return root ? findAllElements(createMatcher(selector), root.children) : [];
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
