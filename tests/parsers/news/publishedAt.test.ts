import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getPublishedAtFromCard } from '~/parsers/news/published-at';

describe('parsers', () => {
	describe('news', () => {
		describe('publishedAt', () => {
			describe('getPublishedAtFromCard', () => {
				const mockArticlePageHtml = (dateTitle: string) => `
					<html>
						<body>
							<span class="js-date-toggle" title="${dateTitle}">
								Date display text
							</span>
						</body>
					</html>
				`;

				let mockFetch: ReturnType<typeof vi.fn>;

				beforeEach(() => {
					mockFetch = vi.fn();
					vi.stubGlobal('fetch', mockFetch);
				});

				afterEach(() => {
					vi.unstubAllGlobals();
				});

				it('should fetch article page and parse date from title attribute', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () =>
							Promise.resolve(
								mockArticlePageHtml('Oct 21, 2025 at 23:09 BST'),
							),
					});

					const result = await getPublishedAtFromCard(204956);

					expect(result).toBeInstanceOf(Date);
					// Should parse "Oct 21, 2025 23:09" (after removing "at" and "BST")
					expect(result.getFullYear()).toBe(2025);
					expect(result.getMonth()).toBe(9); // October is month 9 (0-indexed)
					expect(result.getDate()).toBe(21);
					expect(mockFetch).toHaveBeenCalledWith(
						'https://www.vlr.gg/204956',
						expect.any(Object),
					);
				});

				it('should call vlr client with correct article ID', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () =>
							Promise.resolve(
								mockArticlePageHtml('Jan 15, 2025 at 14:30 EST'),
							),
					});

					await getPublishedAtFromCard(123456);

					expect(mockFetch).toHaveBeenCalledWith(
						'https://www.vlr.gg/123456',
						expect.any(Object),
					);
				});

				it('should parse different date formats correctly', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () =>
							Promise.resolve(
								mockArticlePageHtml('Jan 1, 2025 at 00:00 UTC'),
							),
					});

					const result = await getPublishedAtFromCard(123456);

					expect(result).toBeInstanceOf(Date);
					expect(result.getFullYear()).toBe(2025);
					expect(result.getMonth()).toBe(0); // January is month 0
					expect(result.getDate()).toBe(1);
				});

				it('should handle different timezone abbreviations', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () =>
							Promise.resolve(
								mockArticlePageHtml('Dec 25, 2024 at 12:00 PST'),
							),
					});

					const result = await getPublishedAtFromCard(654321);

					expect(result).toBeInstanceOf(Date);
					expect(result.getFullYear()).toBe(2024);
					expect(result.getMonth()).toBe(11); // December is month 11
					expect(result.getDate()).toBe(25);
				});

				it('should throw error when fetch fails', async () => {
					mockFetch.mockResolvedValue({
						ok: false,
						statusText: 'Not Found',
					});

					await expect(() => getPublishedAtFromCard(204956)).rejects.toThrow(
						'Failed to fetch article page: Not Found',
					);
				});

				it('should throw error when date element is missing from article page', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () =>
							Promise.resolve('<html><body>No date here</body></html>'),
					});

					await expect(() => getPublishedAtFromCard(204956)).rejects.toThrow(
						'Date element with class "js-date-toggle" not found on article page',
					);
				});

				it('should throw error when title attribute is missing', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () =>
							Promise.resolve(`
						<html>
							<body>
								<span class="js-date-toggle">Date text</span>
							</body>
						</html>
					`),
					});

					await expect(() => getPublishedAtFromCard(204956)).rejects.toThrow(
						'Title attribute not found on date element',
					);
				});

				it('should throw error when date string is invalid', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () =>
							Promise.resolve(mockArticlePageHtml('invalid date string')),
					});

					await expect(() => getPublishedAtFromCard(204956)).rejects.toThrow(
						'Invalid date format:',
					);
				});

				it('should throw error when title is empty', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () => Promise.resolve(mockArticlePageHtml('')),
					});

					await expect(() => getPublishedAtFromCard(204956)).rejects.toThrow(
						'Title attribute not found on date element',
					);
				});

				it('should handle dates with single-digit days', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () =>
							Promise.resolve(
								mockArticlePageHtml('Jul 4, 2025 at 16:00 EDT'),
							),
					});

					const result = await getPublishedAtFromCard(789012);

					expect(result).toBeInstanceOf(Date);
					expect(result.getFullYear()).toBe(2025);
					expect(result.getMonth()).toBe(6); // July is month 6
					expect(result.getDate()).toBe(4);
				});

				it('should handle different article IDs', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () =>
							Promise.resolve(
								mockArticlePageHtml('Mar 15, 2025 at 09:30 GMT'),
							),
					});

					await getPublishedAtFromCard(999999);

					expect(mockFetch).toHaveBeenCalledWith(
						'https://www.vlr.gg/999999',
						expect.any(Object),
					);
				});

				it('should handle dates with different time zones correctly', async () => {
					mockFetch.mockResolvedValue({
						ok: true,
						statusText: 'OK',
						text: () =>
							Promise.resolve(
								mockArticlePageHtml('Nov 11, 2024 at 18:45 CET'),
							),
					});

					const result = await getPublishedAtFromCard(111111);

					expect(result).toBeInstanceOf(Date);
					expect(result.getFullYear()).toBe(2024);
					expect(result.getMonth()).toBe(10); // November is month 10
					expect(result.getDate()).toBe(11);
				});
			});
		});
	});
});
