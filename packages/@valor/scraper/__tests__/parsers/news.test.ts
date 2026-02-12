import { describe, expect, it } from 'vitest';
import { parseNewsList } from '~/parsers/news/index';
import { NEWS_HTML } from '../fixtures/html/news';

describe('parseNewsList', () => {
	it('should parse news items', () => {
		const result = parseNewsList(NEWS_HTML);
		expect(result.isOk()).toBe(true);

		const items = result._unsafeUnwrap();
		expect(items).toHaveLength(2);

		const first = items[0]!;
		expect(first.id).toBe(620146);
		expect(first.title).toBe(
			'EDward Gaming earns Masters spot with 3-1 over Bilibili Gaming',
		);
		expect(first.region).toBe('cn');
		expect(first.publishedAt).toBe('February 9, 2026');
		expect(first.url).toContain('/620146/');

		const second = items[1]!;
		expect(second.id).toBe(619852);
		expect(second.title).toBe('DRX and PRX set up Kickoff lower bracket match');
		expect(second.region).toBe('kr');
		expect(second.publishedAt).toBe('February 8, 2026');
	});

	it('should return empty array for HTML with no news', () => {
		const result = parseNewsList('<div>No news</div>');
		expect(result.isOk()).toBe(true);
		expect(result._unsafeUnwrap()).toHaveLength(0);
	});
});
