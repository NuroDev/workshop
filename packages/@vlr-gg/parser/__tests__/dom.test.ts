import type { Element } from 'domhandler';
import { parseDocument } from 'htmlparser2';
import { describe, expect, it } from 'vite-plus/test';

import {
	extractIdFromUrl,
	extractSlugFromUrl,
	getAttribute,
	getChildren,
	getText,
	parseHtml,
	parseIntSafe,
	parseNumber,
	querySelector,
	querySelectorAll,
} from '#/utils/dom.ts';

describe('parseHtml', () => {
	it('should return a document with children', () => {
		const doc = parseHtml('<div>hello</div>');
		expect(doc.children.length).toBeGreaterThan(0);
	});
});

describe('querySelector', () => {
	it('should find an element by tag name', () => {
		const doc = parseDocument('<div><span>hi</span></div>');
		const el = querySelector(doc, 'span');
		expect(el).not.toBeNull();
		expect(getText(el)).toBe('hi');
	});

	it('should find an element by class', () => {
		const doc = parseDocument('<div class="foo">bar</div>');
		expect(querySelector(doc, 'div.foo')).not.toBeNull();
	});

	it('should find an element by multiple classes', () => {
		const doc = parseDocument('<div class="foo bar baz">x</div>');
		expect(querySelector(doc, 'div.foo.bar')).not.toBeNull();
	});

	it('should find an element by ID', () => {
		const doc = parseDocument('<div id="main">x</div>');
		expect(querySelector(doc, 'div#main')).not.toBeNull();
	});

	it('should find an element by attribute', () => {
		const doc = parseDocument('<div data-id="42">x</div>');
		expect(querySelector(doc, 'div[data-id="42"]')).not.toBeNull();
	});

	it('should find an element by attribute presence only', () => {
		const doc = parseDocument('<div data-active>x</div>');
		expect(querySelector(doc, 'div[data-active]')).not.toBeNull();
	});

	it('should return null when no match', () => {
		const doc = parseDocument('<div>x</div>');
		expect(querySelector(doc, 'span')).toBeNull();
	});

	it('should not match when class is missing', () => {
		const doc = parseDocument('<div class="foo">x</div>');
		expect(querySelector(doc, 'div.bar')).toBeNull();
	});

	it('should find nested elements', () => {
		const doc = parseDocument('<div><ul><li class="item">a</li></ul></div>');
		const el = querySelector(doc, 'li.item');
		expect(getText(el)).toBe('a');
	});
});

describe('querySelectorAll', () => {
	it('should return all matching elements', () => {
		const doc = parseDocument(
			'<ul><li class="item">a</li><li class="item">b</li><li>c</li></ul>',
		);
		const items = querySelectorAll(doc, 'li.item');
		expect(items).toHaveLength(2);
	});

	it('should return empty array when no matches', () => {
		const doc = parseDocument('<div>x</div>');
		expect(querySelectorAll(doc, 'span')).toHaveLength(0);
	});
});

describe('getText', () => {
	it('should return text content of an element', () => {
		const doc = parseDocument('<div>hello world</div>');
		const el = querySelector(doc, 'div');
		expect(getText(el)).toBe('hello world');
	});

	it('should concatenate text from nested elements', () => {
		const doc = parseDocument('<div><span>hello</span> <span>world</span></div>');
		const el = querySelector(doc, 'div');
		expect(getText(el)).toBe('hello world');
	});

	it('should return empty string for null', () => {
		expect(getText(null)).toBe('');
	});

	it('should return empty string for undefined', () => {
		expect(getText(undefined)).toBe('');
	});

	it('should trim whitespace', () => {
		const doc = parseDocument('<div>  hello  </div>');
		expect(getText(querySelector(doc, 'div'))).toBe('hello');
	});
});

describe('getAttribute', () => {
	it('should return the attribute value', () => {
		const doc = parseDocument('<a href="/test">link</a>');
		const el = querySelector(doc, 'a');
		expect(getAttribute(el, 'href')).toBe('/test');
	});

	it('should return undefined for missing attribute', () => {
		const doc = parseDocument('<div>x</div>');
		const el = querySelector(doc, 'div');
		expect(getAttribute(el, 'href')).toBeUndefined();
	});

	it('should return undefined for null node', () => {
		expect(getAttribute(null, 'href')).toBeUndefined();
	});
});

describe('getChildren', () => {
	it('should return only element children', () => {
		const doc = parseDocument('<div><span>a</span> text <span>b</span></div>');
		const el = querySelector(doc, 'div');
		const children = getChildren(el as Element);
		expect(children).toHaveLength(2);
		expect(children[0]?.tagName).toBe('span');
	});

	it('should return empty array for element with no children', () => {
		const doc = parseDocument('<div></div>');
		const el = querySelector(doc, 'div');
		expect(getChildren(el as Element)).toHaveLength(0);
	});
});

describe('extractIdFromUrl', () => {
	it('should extract ID from a VLR.gg URL', () => {
		expect(extractIdFromUrl('/123/some-slug')).toBe(123);
	});

	it('should extract ID from a deeper path', () => {
		expect(extractIdFromUrl('/event/456/masters-tokyo')).toBe(456);
	});

	it('should return null for URL with no ID', () => {
		expect(extractIdFromUrl('/no-id-here')).toBeNull();
	});

	it('should return null for empty string', () => {
		expect(extractIdFromUrl('')).toBeNull();
	});
});

describe('extractSlugFromUrl', () => {
	it('should extract slug from URL', () => {
		expect(extractSlugFromUrl('/123/some-slug')).toBe('some-slug');
	});

	it('should handle trailing slash', () => {
		expect(extractSlugFromUrl('/456/masters-tokyo/')).toBe('masters-tokyo');
	});

	it('should return empty string when no slug', () => {
		expect(extractSlugFromUrl('/no-match')).toBe('');
	});
});

describe('parseNumber', () => {
	it('should parse a simple number', () => {
		expect(parseNumber('42')).toBe(42);
	});

	it('should parse a float', () => {
		expect(parseNumber('67.8')).toBe(67.8);
	});

	it('should strip commas', () => {
		expect(parseNumber('1,234')).toBe(1234);
	});

	it('should strip percent signs', () => {
		expect(parseNumber('67.8%')).toBe(67.8);
	});

	it('should trim whitespace', () => {
		expect(parseNumber('  42  ')).toBe(42);
	});

	it('should return undefined for non-numeric input', () => {
		expect(parseNumber('abc')).toBeUndefined();
	});

	it('should return undefined for empty string', () => {
		expect(parseNumber('')).toBeUndefined();
	});
});

describe('parseIntSafe', () => {
	it('should parse an integer', () => {
		expect(parseIntSafe('42')).toBe(42);
	});

	it('should strip commas', () => {
		expect(parseIntSafe('1,234')).toBe(1234);
	});

	it('should truncate floats to integer', () => {
		expect(parseIntSafe('67.8')).toBe(67);
	});

	it('should trim whitespace', () => {
		expect(parseIntSafe('  42  ')).toBe(42);
	});

	it('should return undefined for non-numeric input', () => {
		expect(parseIntSafe('abc')).toBeUndefined();
	});

	it('should return undefined for empty string', () => {
		expect(parseIntSafe('')).toBeUndefined();
	});
});
