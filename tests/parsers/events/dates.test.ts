import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getDatesFromCard } from '~/parsers/events';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('events', () => {
		describe('dates', () => {
			describe('getDatesFromCard', () => {
				it('should extract dates from valid element', () => {
					const html = `
						<div>
							<div class="mod-dates">
								Sep 12, 2025 - Oct 5, 2025
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getDatesFromCard(el as Element);

					expect(result).toBe('Sep 12, 2025 - Oct 5, 2025');
				});

				it('should trim whitespace from dates', () => {
					const html = `
						<div>
							<div class="mod-dates">
								   Jun 23 - 27, 2022
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getDatesFromCard(el as Element);

					expect(result).toBe('Jun 23 - 27, 2022');
				});

				it('should extract single date', () => {
					const html = `
						<div>
							<div class="mod-dates">Jun 30, 2022</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getDatesFromCard(el as Element);

					expect(result).toBe('Jun 30, 2022');
				});

				it('should ignore nested elements and only get direct text', () => {
					const html = `
						<div>
							<div class="mod-dates">
								Sep 12, 2025 - Oct 5, 2025<span> (extra text)</span>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getDatesFromCard(el as Element);

					expect(result).toBe('Sep 12, 2025 - Oct 5, 2025');
				});

				it('should throw error when .mod-dates element is missing', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getDatesFromCard(el as Element)).toThrow(
						'No `.mod-dates` element found in card',
					);
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, '.nonexistent');

					expect(() => getDatesFromCard(el as Element)).toThrow();
				});
			});
		});
	});
});
