import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getEventTitleFromCard } from '~/parsers/events/title';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('events', () => {
		describe('title', () => {
			describe('getTitleFromCard', () => {
				it('should extract title from valid element', () => {
					const html = `
						<div>
							<div class="event-item-title">Champions Tour 2023: Masters Tokyo</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventTitleFromCard(el as Element);

					expect(result).toBe('Champions Tour 2023: Masters Tokyo');
				});

				it('should trim whitespace from title', () => {
					const html = `
						<div>
							<div class="event-item-title">
								   VCT 2025: Pacific Kickoff
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventTitleFromCard(el as Element);

					expect(result).toBe('VCT 2025: Pacific Kickoff');
				});

				it('should extract title with special characters', () => {
					const html = `
						<div>
							<div class="event-item-title">Test: Event & Tournament - 2024</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventTitleFromCard(el as Element);

					expect(result).toBe('Test: Event & Tournament - 2024');
				});

				it('should extract title with numbers', () => {
					const html = `
						<div>
							<div class="event-item-title">VCT 2025 Stage 1</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventTitleFromCard(el as Element);

					expect(result).toBe('VCT 2025 Stage 1');
				});

				it('should extract long title', () => {
					const longTitle =
						'Valorant Champions Tour 2024: Masters Stage Event - International Tournament';
					const html = `
						<div>
							<div class="event-item-title">${longTitle}</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventTitleFromCard(el as Element);

					expect(result).toBe(longTitle);
				});

				it('should throw error when title element is missing', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventTitleFromCard(el as Element)).toThrow(
						'No `.event-item-title` element found in card',
					);
				});

				it('should handle empty title element', () => {
					const html = `
						<div>
							<div class="event-item-title"></div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventTitleFromCard(el as Element);

					expect(result).toBe('');
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, '.nonexistent');

					expect(() => getEventTitleFromCard(el as Element)).toThrow();
				});
			});
		});
	});
});
