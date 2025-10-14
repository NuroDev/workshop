import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getEventPrizePoolFromCard } from '~/parsers/events/prize';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('events', () => {
		describe('prize', () => {
			describe('getPrizePoolFromCard', () => {
				it('should extract prize pool with dollar sign and commas', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize">$100,000</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBe(100_000);
				});

				it('should extract prize pool without formatting', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize">50000</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBe(50_000);
				});

				it('should extract large prize pool', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize">$1,000,000</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBe(1_000_000);
				});

				it('should handle prize pool with decimal values', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize">$75,500.50</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBe(75_500.5);
				});

				it('should trim whitespace from prize pool', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize">   $25,000   </div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBe(25_000);
				});

				it('should return null when prize pool is TBD', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize">TBD</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBeNull();
				});

				it('should return null when prize pool element is missing', () => {
					const html = `
						<div>
							<div class="event-item-inner"></div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBeNull();
				});

				it('should return null when prize pool is empty', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize"></div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBeNull();
				});

				it('should return null when prize pool contains only whitespace', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize">   </div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBeNull();
				});

				it('should return null when prize pool is invalid text', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize">Not a number</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBeNull();
				});

				it('should handle prize pool with only dollar sign', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize">$</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBeNull();
				});

				it('should handle prize pool with multiple dollar signs', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div class="mod-prize">$$100,000</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventPrizePoolFromCard(el as Element);

					expect(result).toBe(100_000);
				});
			});
		});
	});
});
