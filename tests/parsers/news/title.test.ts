import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getNewsTitleFromCard } from '~/parsers/news/title';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('news', () => {
		describe('title', () => {
			describe('getNewsTitleFromCard', () => {
				it('should extract title from valid element', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="text-of-title">Sentinels sign former EG player N4RRATE</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsTitleFromCard(el as Element);

					expect(result).toBe('Sentinels sign former EG player N4RRATE');
				});

				it('should trim whitespace from title', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="text-of-title">
									   Team Liquid announce major roster changes
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsTitleFromCard(el as Element);

					expect(result).toBe('Team Liquid announce major roster changes');
				});

				it('should extract title with special characters', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="text-of-title">Fnatic's victory: A 3-0 sweep & dominant performance</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsTitleFromCard(el as Element);

					expect(result).toBe(
						"Fnatic's victory: A 3-0 sweep & dominant performance",
					);
				});

				it('should extract title with numbers', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="text-of-title">VCT 2025: Top 10 players to watch</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsTitleFromCard(el as Element);

					expect(result).toBe('VCT 2025: Top 10 players to watch');
				});

				it('should extract long title', () => {
					const longTitle =
						'Valorant Champions Tour 2025: Complete roster changes, transfer news, and team updates for the upcoming season';
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="text-of-title">${longTitle}</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsTitleFromCard(el as Element);

					expect(result).toBe(longTitle);
				});

				it('should handle title with line breaks', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="text-of-title">
DRX qualify for Masters
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsTitleFromCard(el as Element);

					expect(result).toBe('DRX qualify for Masters');
				});

				it('should handle empty title element', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="text-of-title"></div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsTitleFromCard(el as Element);

					expect(result).toBe('');
				});

				it('should throw error when no child elements found', () => {
					const html = '<a class="wf-module-item"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getNewsTitleFromCard(el as Element)).toThrow(
						'No child elements found in news card',
					);
				});

				it('should throw error when title element is missing', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content"></div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getNewsTitleFromCard(el as Element)).toThrow(
						'No title element found in news card content',
					);
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, '.nonexistent');

					expect(() => getNewsTitleFromCard(el as Element)).toThrow();
				});
			});
		});
	});
});
