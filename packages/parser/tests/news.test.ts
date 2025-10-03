import { describe, expect, test } from 'bun:test';

import { parser } from '../src/index';

describe('parser', () => {
	describe('news', () => {
		test('should parse news articles from valid HTML', () => {
			const html = `
			<a class="wf-module-item" href="/news/123">
				<div style="flex: 1">
					<div>Breaking News Article</div>
					<div>This is a description of the article that provides more detail.</div>
					<div class="ge-text-light">VLR.gg • 2 hours ago • by John Doe</div>
				</div>
			</a>
		`;

			const articles = parser.news(html);

			expect(articles).toHaveLength(1);
			expect(articles[0]).toMatchObject({
				title: 'Breaking News Article',
				description:
					'This is a description of the article that provides more detail.',
				author: 'John Doe',
				date: '2 hours ago',
				url: 'https://www.vlr.gg/news/123',
			});
		});

		test('should return empty array when no news articles found', () => {
			const html = '<div></div>';

			const articles = parser.news(html);

			expect(articles).toHaveLength(0);
		});

		test('should parse multiple news articles', () => {
			const html = `
			<a class="wf-module-item" href="/news/1">
				<div style="flex: 1">
					<div>Article 1</div>
					<div>Description 1</div>
					<div class="ge-text-light">VLR.gg • 1 day ago • by Author 1</div>
				</div>
			</a>
			<a class="wf-module-item" href="/news/2">
				<div style="flex: 1">
					<div>Article 2</div>
					<div>Description 2</div>
					<div class="ge-text-light">VLR.gg • 2 days ago • by Author 2</div>
				</div>
			</a>
		`;

			const articles = parser.news(html);

			expect(articles).toHaveLength(2);
			expect(articles[0].title).toBe('Article 1');
			expect(articles[0].author).toBe('Author 1');
			expect(articles[1].title).toBe('Article 2');
			expect(articles[1].author).toBe('Author 2');
		});

		test('should handle missing author gracefully', () => {
			const html = `
			<a class="wf-module-item" href="/news/456">
				<div style="flex: 1">
					<div>No Author Article</div>
					<div>Description without author</div>
					<div class="ge-text-light">VLR.gg • 3 hours ago</div>
				</div>
			</a>
		`;

			const articles = parser.news(html);

			expect(articles).toHaveLength(1);
			expect(articles[0]).toMatchObject({
				title: 'No Author Article',
				description: 'Description without author',
				author: '',
				date: '3 hours ago',
				url: 'https://www.vlr.gg/news/456',
			});
		});

		test('should handle missing metadata gracefully', () => {
			const html = `
			<a class="wf-module-item" href="/news/789">
				<div style="flex: 1">
					<div>Minimal Article</div>
					<div>Minimal description</div>
					<div class="ge-text-light"></div>
				</div>
			</a>
		`;

			const articles = parser.news(html);

			expect(articles).toHaveLength(1);
			expect(articles[0]).toMatchObject({
				title: 'Minimal Article',
				description: 'Minimal description',
				author: '',
				date: '',
				url: 'https://www.vlr.gg/news/789',
			});
		});
	});
});
