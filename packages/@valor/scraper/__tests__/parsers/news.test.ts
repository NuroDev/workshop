import { describe, expect, it } from 'vitest';

import { parseNewsList } from '~/parsers/news';
import type { ParsedNewsItem } from '~/types';
import NEWS_HTML from '../fixtures/html/news.html?raw';

describe('parseNewsList', () => {
	it('should parse news items', () => {
		const result = parseNewsList(NEWS_HTML);
		expect(result.isOk()).toBe(true);

		const items = result.unwrap();
		expect(items).toHaveLength(2);

		const [first, second] = items as [ParsedNewsItem, ParsedNewsItem];
		expect(first.id).toBe(620146);
		expect(first.title).toBe(
			'EDward Gaming earns Masters spot with 3-1 over Bilibili Gaming',
		);
		expect(first.region).toBe('cn');
		expect(first.publishedAt).toBe('February 9, 2026');
		expect(first.url).toContain('/620146/');

		expect(second.id).toBe(619852);
		expect(second.title).toBe('DRX and PRX set up Kickoff lower bracket match');
		expect(second.region).toBe('kr');
		expect(second.publishedAt).toBe('February 8, 2026');
	});

	it('should return empty array for HTML with no news', () => {
		const result = parseNewsList('<div>No news</div>');
		expect(result.isOk()).toBe(true);
		expect(result.unwrap()).toHaveLength(0);
	});
});
