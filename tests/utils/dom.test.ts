import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import {
	eq,
	filter,
	first,
	getAttribute,
	getChildren,
	getText,
	hasClass,
	map,
	parseHtml,
	querySelector,
	querySelectorAll,
	removeChildren,
} from '~/utils/dom';

describe('utils', () => {
	describe('dom', () => {
		describe('parseHtml', () => {
			it('should parse simple HTML string', () => {
				const html = '<div>Hello</div>';
				const doc = parseHtml(html);

				expect(doc).toBeDefined();
				expect(doc.type).toBe('root');
			});

			it('should parse complex HTML with nested elements', () => {
				const html =
					'<div class="container"><span>Text</span><a href="#">Link</a></div>';
				const doc = parseHtml(html);

				expect(doc).toBeDefined();
				expect(doc.children).toBeDefined();
				expect(doc.children.length).toBeGreaterThan(0);
			});

			it('should parse empty HTML string', () => {
				const html = '';
				const doc = parseHtml(html);

				expect(doc).toBeDefined();
				expect(doc.type).toBe('root');
			});
		});

		describe('getText', () => {
			it('should extract text from single element', () => {
				const html = '<div>Hello World</div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');

				const text = getText(el as Element);

				expect(text).toBe('Hello World');
			});

			it('should extract text from nested elements', () => {
				const html = '<div>Hello <span>World</span></div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');

				const text = getText(el as Element);

				expect(text).toBe('Hello World');
			});

			it('should trim whitespace from text', () => {
				const html = '<div>  Hello World  </div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');

				const text = getText(el as Element);

				expect(text).toBe('Hello World');
			});

			it('should return empty string for element with no text', () => {
				const html = '<div></div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');

				const text = getText(el as Element);

				expect(text).toBe('');
			});

			it('should extract text from array of elements', () => {
				const html = '<div>Hello</div><div>World</div>';
				const doc = parseHtml(html);
				const els = querySelectorAll(doc, 'div');

				const text = getText(els);

				expect(text).toBe('HelloWorld');
			});
		});

		describe('getAttribute', () => {
			it('should get attribute value from element', () => {
				const html = '<a href="https://example.com">Link</a>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'a');

				const href = getAttribute(el as Element, 'href');

				expect(href).toBe('https://example.com');
			});

			it('should get class attribute', () => {
				const html = '<div class="foo bar">Content</div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');

				const className = getAttribute(el as Element, 'class');

				expect(className).toBe('foo bar');
			});

			it('should return undefined for non-existent attribute', () => {
				const html = '<div>Content</div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');

				const result = getAttribute(el as Element, 'href');

				expect(result).toBeUndefined();
			});

			it('should return undefined for non-tag element', () => {
				const html = '<div>Text content</div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');
				const textNode = (el as Element).children?.[0];

				const result = getAttribute(textNode as Element, 'class');

				expect(result).toBeUndefined();
			});

			it('should handle empty attribute value', () => {
				const html = '<input disabled="">';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'input');

				const result = getAttribute(el as Element, 'disabled');

				expect(result).toBe('');
			});
		});

		describe('querySelectorAll', () => {
			it('should find elements by class selector', () => {
				const html =
					'<div class="foo">1</div><div class="foo">2</div><div>3</div>';
				const doc = parseHtml(html);

				const elements = querySelectorAll(doc, '.foo');

				expect(elements).toHaveLength(2);
				expect(getText(elements[0])).toBe('1');
				expect(getText(elements[1])).toBe('2');
			});

			it('should find elements by tag selector', () => {
				const html = '<div>1</div><span>2</span><div>3</div>';
				const doc = parseHtml(html);

				const elements = querySelectorAll(doc, 'div');

				expect(elements).toHaveLength(2);
				expect(getText(elements[0])).toBe('1');
				expect(getText(elements[1])).toBe('3');
			});

			it('should find elements by multiple classes', () => {
				const html =
					'<div class="foo bar">1</div><div class="foo">2</div><div class="bar">3</div>';
				const doc = parseHtml(html);

				const elements = querySelectorAll(doc, '.foo.bar');

				expect(elements).toHaveLength(1);
				expect(getText(elements[0])).toBe('1');
			});

			it('should find elements by tag with class', () => {
				const html = '<div class="foo">1</div><span class="foo">2</span>';
				const doc = parseHtml(html);

				const elements = querySelectorAll(doc, 'div.foo');

				expect(elements).toHaveLength(1);
				expect(getText(elements[0])).toBe('1');
			});

			it('should find elements by descendant selector', () => {
				const html = '<div class="container"><span>1</span></div><span>2</span>';
				const doc = parseHtml(html);

				const elements = querySelectorAll(doc, '.container span');

				expect(elements).toHaveLength(1);
				expect(getText(elements[0])).toBe('1');
			});

			it('should find elements by nested descendant selector', () => {
				const html =
					'<div class="outer"><div class="inner"><a href="#">Link</a></div></div>';
				const doc = parseHtml(html);

				const elements = querySelectorAll(doc, '.outer .inner a');

				expect(elements).toHaveLength(1);
				expect(getText(elements[0])).toBe('Link');
			});

			it('should return empty array when no elements match', () => {
				const html = '<div>Content</div>';
				const doc = parseHtml(html);

				const elements = querySelectorAll(doc, '.nonexistent');

				expect(elements).toHaveLength(0);
			});

			it('should work with array of nodes', () => {
				const html =
					'<div class="container"><span class="foo">1</span></div><div><span class="foo">2</span></div>';
				const doc = parseHtml(html);
				const containers = querySelectorAll(doc, 'div');

				const elements = querySelectorAll(containers, '.foo');

				expect(elements).toHaveLength(2);
			});
		});

		describe('querySelector', () => {
			it('should find first element by class selector', () => {
				const html = '<div class="foo">1</div><div class="foo">2</div>';
				const doc = parseHtml(html);

				const element = querySelector(doc, '.foo');

				expect(element).not.toBeNull();
				expect(getText(element as Element)).toBe('1');
			});

			it('should find first element by tag selector', () => {
				const html = '<div>1</div><div>2</div>';
				const doc = parseHtml(html);

				const element = querySelector(doc, 'div');

				expect(element).not.toBeNull();
				expect(getText(element as Element)).toBe('1');
			});

			it('should return null when no element matches', () => {
				const html = '<div>Content</div>';
				const doc = parseHtml(html);

				const element = querySelector(doc, '.nonexistent');

				expect(element).toBeNull();
			});

			it('should find element by descendant selector', () => {
				const html = '<div class="container"><span>Text</span></div>';
				const doc = parseHtml(html);

				const element = querySelector(doc, '.container span');

				expect(element).not.toBeNull();
				expect(getText(element as Element)).toBe('Text');
			});
		});

		describe('filter', () => {
			it('should filter elements by predicate', () => {
				const html =
					'<div class="foo">1</div><div class="bar">2</div><div class="foo">3</div>';
				const doc = parseHtml(html);
				const elements = querySelectorAll(doc, 'div');

				const filtered = filter(elements, (el) => hasClass(el, 'foo'));

				expect(filtered).toHaveLength(2);
				expect(getText(filtered[0])).toBe('1');
				expect(getText(filtered[1])).toBe('3');
			});

			it('should provide index to predicate', () => {
				const html = '<div>1</div><div>2</div><div>3</div>';
				const doc = parseHtml(html);
				const elements = querySelectorAll(doc, 'div');

				const filtered = filter(elements, (_, index) => index % 2 === 0);

				expect(filtered).toHaveLength(2);
				expect(getText(filtered[0])).toBe('1');
				expect(getText(filtered[1])).toBe('3');
			});

			it('should return empty array when no elements match', () => {
				const html = '<div class="foo">1</div><div class="foo">2</div>';
				const doc = parseHtml(html);
				const elements = querySelectorAll(doc, 'div');

				const filtered = filter(elements, (el) => hasClass(el, 'bar'));

				expect(filtered).toHaveLength(0);
			});
		});

		describe('eq', () => {
			it('should get element at index', () => {
				const html = '<div>1</div><div>2</div><div>3</div>';
				const doc = parseHtml(html);
				const elements = querySelectorAll(doc, 'div');

				const element = eq(elements, 1);

				expect(element).toBeDefined();
				expect(getText(element as Element)).toBe('2');
			});

			it('should return undefined for out of bounds index', () => {
				const html = '<div>1</div><div>2</div>';
				const doc = parseHtml(html);
				const elements = querySelectorAll(doc, 'div');

				const element = eq(elements, 5);

				expect(element).toBeUndefined();
			});

			it('should return first element at index 0', () => {
				const html = '<div>1</div><div>2</div>';
				const doc = parseHtml(html);
				const elements = querySelectorAll(doc, 'div');

				const element = eq(elements, 0);

				expect(element).toBeDefined();
				expect(getText(element as Element)).toBe('1');
			});
		});

		describe('first', () => {
			it('should get first element from array', () => {
				const html = '<div>1</div><div>2</div><div>3</div>';
				const doc = parseHtml(html);
				const elements = querySelectorAll(doc, 'div');

				const element = first(elements);

				expect(element).toBeDefined();
				expect(getText(element as Element)).toBe('1');
			});

			it('should return undefined for empty array', () => {
				const elements: Array<Element> = [];

				const element = first(elements);

				expect(element).toBeUndefined();
			});
		});

		describe('map', () => {
			it('should map elements to values', () => {
				const html = '<div>1</div><div>2</div><div>3</div>';
				const doc = parseHtml(html);
				const elements = querySelectorAll(doc, 'div');

				const texts = map(elements, (el) => getText(el));

				expect(texts).toEqual(['1', '2', '3']);
			});

			it('should provide index to callback', () => {
				const html = '<div>a</div><div>b</div>';
				const doc = parseHtml(html);
				const elements = querySelectorAll(doc, 'div');

				const indexed = map(elements, (el, index) => `${getText(el)}-${index}`);

				expect(indexed).toEqual(['a-0', 'b-1']);
			});

			it('should return empty array for empty input', () => {
				const elements: Array<Element> = [];

				const result = map(elements, (el) => getText(el));

				expect(result).toEqual([]);
			});

			it('should map to different types', () => {
				const html = '<div>1</div><div>2</div><div>3</div>';
				const doc = parseHtml(html);
				const elements = querySelectorAll(doc, 'div');

				const numbers = map(elements, (el) => Number.parseInt(getText(el), 10));

				expect(numbers).toEqual([1, 2, 3]);
			});
		});

		describe('hasClass', () => {
			it('should return true when element has class', () => {
				const html = '<div class="foo bar">Content</div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');

				const result = hasClass(el as Element, 'foo');

				expect(result).toBe(true);
			});

			it('should return true for multiple classes', () => {
				const html = '<div class="foo bar baz">Content</div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');

				expect(hasClass(el as Element, 'foo')).toBe(true);
				expect(hasClass(el as Element, 'bar')).toBe(true);
				expect(hasClass(el as Element, 'baz')).toBe(true);
			});

			it('should return false when element does not have class', () => {
				const html = '<div class="foo">Content</div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');

				const result = hasClass(el as Element, 'bar');

				expect(result).toBe(false);
			});

			it('should return false for element with no class attribute', () => {
				const html = '<div>Content</div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');

				const result = hasClass(el as Element, 'foo');

				expect(result).toBe(false);
			});

			it('should return false for non-tag element', () => {
				const html = '<div>Text content</div>';
				const doc = parseHtml(html);
				const el = querySelector(doc, 'div');
				const textNode = (el as Element).children?.[0];

				const result = hasClass(textNode as Element, 'foo');

				expect(result).toBe(false);
			});
		});

		describe('getChildren', () => {
			it('should get all direct child elements', () => {
				const html = '<ul><li>1</li><li>2</li><li>3</li></ul>';
				const doc = parseHtml(html);
				const ul = querySelector(doc, 'ul');

				const children = getChildren(ul as Element);

				expect(children).toHaveLength(3);
				expect(getText(children[0])).toBe('1');
				expect(getText(children[1])).toBe('2');
				expect(getText(children[2])).toBe('3');
			});

			it('should exclude text nodes', () => {
				const html = '<div>Text <span>Element</span> More text</div>';
				const doc = parseHtml(html);
				const div = querySelector(doc, 'div');

				const children = getChildren(div as Element);

				expect(children).toHaveLength(1);
				expect(getText(children[0])).toBe('Element');
			});

			it('should return empty array for element with no children', () => {
				const html = '<div>Only text</div>';
				const doc = parseHtml(html);
				const div = querySelector(doc, 'div');

				const children = getChildren(div as Element);

				expect(children).toHaveLength(0);
			});

			it('should return empty array for non-tag element', () => {
				const html = '<div>Text content</div>';
				const doc = parseHtml(html);
				const div = querySelector(doc, 'div');
				const textNode = (div as Element).children?.[0];

				const children = getChildren(textNode as Element);

				expect(children).toHaveLength(0);
			});
		});

		describe('removeChildren', () => {
			it('should remove child elements and keep text', () => {
				const html = '<div>Price: $100<span>extra</span></div>';
				const doc = parseHtml(html);
				const div = querySelector(doc, 'div');

				const textOnly = removeChildren(div as Element);

				expect(getText(textOnly)).toBe('Price: $100');
			});

			it('should keep all direct text content', () => {
				const html = '<div>Start <span>middle</span> End</div>';
				const doc = parseHtml(html);
				const div = querySelector(doc, 'div');

				const textOnly = removeChildren(div as Element);

				expect(getText(textOnly)).toBe('Start  End');
			});

			it('should handle element with only child elements', () => {
				const html = '<div><span>Only</span><span>Elements</span></div>';
				const doc = parseHtml(html);
				const div = querySelector(doc, 'div');

				const textOnly = removeChildren(div as Element);

				expect(getText(textOnly)).toBe('');
			});

			it('should handle element with only text', () => {
				const html = '<div>Only text</div>';
				const doc = parseHtml(html);
				const div = querySelector(doc, 'div');

				const textOnly = removeChildren(div as Element);

				expect(getText(textOnly)).toBe('Only text');
			});

			it('should not mutate original element', () => {
				const html = '<div>Text<span>child</span></div>';
				const doc = parseHtml(html);
				const div = querySelector(doc, 'div') as Element;
				const originalChildren = div.children?.length;

				removeChildren(div);

				expect(div.children?.length).toBe(originalChildren);
				expect(getText(div)).toBe('Textchild');
			});
		});
	});
});
