import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getEventStatusFromCard } from '~/parsers/events/status';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('events', () => {
		describe('status', () => {
			describe('getStatusFromCard', () => {
				it('should extract status "upcoming"', () => {
					const html = `
						<div>
							<div class="event-item-desc-item-status">upcoming</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventStatusFromCard(el as Element);

					expect(result).toBe('upcoming');
				});

				it('should extract status "ongoing"', () => {
					const html = `
						<div>
							<div class="event-item-desc-item-status">ongoing</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventStatusFromCard(el as Element);

					expect(result).toBe('ongoing');
				});

				it('should extract status "completed"', () => {
					const html = `
						<div>
							<div class="event-item-desc-item-status">completed</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventStatusFromCard(el as Element);

					expect(result).toBe('completed');
				});

				it('should trim whitespace from status', () => {
					const html = `
						<div>
							<div class="event-item-desc-item-status">
								upcoming
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventStatusFromCard(el as Element);

					expect(result).toBe('upcoming');
				});

				it('should throw error when status element is missing', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventStatusFromCard(el as Element)).toThrow(
						'No `.event-item-desc-item-status` element found in card',
					);
				});

				it('should throw error when status value is invalid', () => {
					const html = `
						<div>
							<div class="event-item-desc-item-status">invalid-status</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventStatusFromCard(el as Element)).toThrow(
						'Invalid event status value: invalid-status',
					);
				});

				it('should throw error when status is empty', () => {
					const html = `
						<div>
							<div class="event-item-desc-item-status"></div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventStatusFromCard(el as Element)).toThrow(
						'Invalid event status value:',
					);
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, '.nonexistent');

					expect(() => getEventStatusFromCard(el as Element)).toThrow();
				});
			});
		});
	});
});
