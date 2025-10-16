import { describe, expect, it } from 'vitest';

import { NEWS_LIST_FIXTURE } from '@/fixtures/html/news-list';
import { parseNewsPage } from '~/parsers/news';
import { parseHtml } from '~/utils/dom';

describe('parsers', () => {
	describe('news', () => {
		describe('parseNewsPage', () => {
			it('should parse multiple news articles from HTML fixture', async () => {
				const doc = parseHtml(NEWS_LIST_FIXTURE);

				const result = await parseNewsPage(doc);

				expect(result).toHaveLength(5);
			});

			it('should extract correct data from first article', async () => {
				const doc = parseHtml(NEWS_LIST_FIXTURE);

				const result = await parseNewsPage(doc);

				expect(result).toHaveLength(5);

				expect(result[0]).toMatchObject({
					id: 204956,
					title: 'Sentinels sign former EG player N4RRATE',
					regionCode: 'us',
					regionName: 'United States',
					url: 'https://www.vlr.gg/204956/sentinels-sign-former-eg-player-narrate',
				});
				expect(result[0].publishedAt).toBeInstanceOf(Date);
				expect(result[0].publishedAt.getFullYear()).toBe(2025);
				expect(result[0].publishedAt.getMonth()).toBe(9); // October is month 9
				expect(result[0].publishedAt.getDate()).toBe(14);
			});

			it('should extract correct data from all articles', async () => {
				const doc = parseHtml(NEWS_LIST_FIXTURE);

				const result = await parseNewsPage(doc);

				expect(result).toHaveLength(5);
				expect(result).toMatchObject([
					{
						id: 204956,
						title: 'Sentinels sign former EG player N4RRATE',
						regionCode: 'us',
						regionName: 'United States',
					},
					{
						id: 198234,
						title: 'Team Liquid announce major roster changes for 2025',
						regionCode: 'eu',
						regionName: 'Europe',
					},
					{
						id: 195678,
						title: 'Fnatic dominate EMEA Challengers with 3-0 victory',
						regionCode: 'eu',
						regionName: 'Europe',
					},
					{
						id: 192345,
						title: 'ZETA DIVISION welcome new head coach',
						regionCode: 'jp',
						regionName: 'Japan',
					},
					{
						id: 189012,
						title: 'DRX secure Masters qualification with clutch performance',
						regionCode: 'kr',
						regionName: 'South Korea',
					},
				]);
			});

			it('should parse dates correctly for all articles', async () => {
				const doc = parseHtml(NEWS_LIST_FIXTURE);

				const result = await parseNewsPage(doc);

				expect(result).toHaveLength(5);

				expect(result[0].publishedAt.getFullYear()).toBe(2025);
				expect(result[0].publishedAt.getMonth()).toBe(9); // October
				expect(result[0].publishedAt.getDate()).toBe(14);

				expect(result[1].publishedAt.getFullYear()).toBe(2025);
				expect(result[1].publishedAt.getMonth()).toBe(8); // September
				expect(result[1].publishedAt.getDate()).toBe(28);

				expect(result[2].publishedAt.getFullYear()).toBe(2025);
				expect(result[2].publishedAt.getMonth()).toBe(7); // August
				expect(result[2].publishedAt.getDate()).toBe(15);

				expect(result[3].publishedAt.getFullYear()).toBe(2025);
				expect(result[3].publishedAt.getMonth()).toBe(6); // July
				expect(result[3].publishedAt.getDate()).toBe(4);

				expect(result[4].publishedAt.getFullYear()).toBe(2025);
				expect(result[4].publishedAt.getMonth()).toBe(5); // June
				expect(result[4].publishedAt.getDate()).toBe(20);
			});

			it('should convert relative URLs to absolute', async () => {
				const doc = parseHtml(NEWS_LIST_FIXTURE);

				const result = await parseNewsPage(doc);

				expect(result).toHaveLength(5);

				for (const article of result) {
					expect(article.url).toMatch(/^https:\/\/www\.vlr\.gg\/\d+\/.+$/);
				}
			});

			it('should handle different region codes correctly', async () => {
				const doc = parseHtml(NEWS_LIST_FIXTURE);

				const result = await parseNewsPage(doc);

				expect(result).toHaveLength(5);

				expect(result[0]).toMatchObject({
					regionCode: 'us',
					regionName: 'United States',
				});
				expect(result[1]).toMatchObject({
					regionCode: 'eu',
					regionName: 'Europe',
				});
				expect(result[3]).toMatchObject({
					regionCode: 'jp',
					regionName: 'Japan',
				});
				expect(result[4]).toMatchObject({
					regionCode: 'kr',
					regionName: 'South Korea',
				});
			});

			it('should return empty array when no news cards found', async () => {
				const html = '<html><body><div>No news articles</div></body></html>';
				const doc = parseHtml(html);

				const result = await parseNewsPage(doc);

				expect(result).toEqual([]);
			});

			it('should skip articles with invalid IDs (href="//")', async () => {
				const html = `
					<div class="wf-card news-container">
						<a class="wf-module-item" href="/204956/valid-article">
							<div class="wf-module-item-content">
								<div class="text-of-title">Valid Article</div>
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
									• October 14, 2025 • by Author
								</div>
							</div>
						</a>
						<a class="wf-module-item" href="//">
							<div class="wf-module-item-content">
								<div class="text-of-title">Invalid Article</div>
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
									• October 14, 2025 • by Author
								</div>
							</div>
						</a>
						<a class="wf-module-item" href="/198234/another-valid-article">
							<div class="wf-module-item-content">
								<div class="text-of-title">Another Valid Article</div>
								<div class="ge-text-light">
									<i class="flag-icon mod-eu"></i>
									• September 28, 2025 • by Editor
								</div>
							</div>
						</a>
					</div>
				`;
				const doc = parseHtml(html);

				const result = await parseNewsPage(doc);

				expect(result).toHaveLength(2);
				expect(result[0].id).toBe(204956);
				expect(result[1].id).toBe(198234);
			});

			it('should handle articles with long titles', async () => {
				const longTitle =
					'Valorant Champions Tour 2025: Complete breakdown of roster changes, transfer news, and team updates';
				const html = `
					<div class="wf-card news-container">
						<a class="wf-module-item" href="/123456/long-article-title">
							<div class="wf-module-item-content">
								<div class="text-of-title">${longTitle}</div>
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
									• October 14, 2025 • by Author
								</div>
							</div>
						</a>
					</div>
				`;
				const doc = parseHtml(html);

				const result = await parseNewsPage(doc);

				expect(result).toHaveLength(1);
				expect(result[0].title).toBe(longTitle);
			});

			it('should handle all data types correctly', async () => {
				const doc = parseHtml(NEWS_LIST_FIXTURE);

				const result = await parseNewsPage(doc);

				expect(result).toHaveLength(5);

				for (const article of result) {
					expect(typeof article.id).toBe('number');
					expect(typeof article.title).toBe('string');
					expect(typeof article.url).toBe('string');
					expect(typeof article.regionCode).toBe('string');
					expect(typeof article.regionName).toBe('string');
					expect(article.publishedAt).toBeInstanceOf(Date);
				}
			});

			it('should preserve title formatting and special characters', async () => {
				const html = `
					<div class="wf-card news-container">
						<a class="wf-module-item" href="/123456/special-chars">
							<div class="wf-module-item-content">
								<div class="text-of-title">Team's victory: A 3-0 sweep & dominant performance</div>
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
									• October 14, 2025 • by Author
								</div>
							</div>
						</a>
					</div>
				`;
				const doc = parseHtml(html);

				const result = await parseNewsPage(doc);

				expect(result).toHaveLength(1);

				expect(result[0].title).toBe(
					"Team's victory: A 3-0 sweep & dominant performance",
				);
			});
		});
	});
});
