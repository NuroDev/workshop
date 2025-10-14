import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getEventDatesFromCard } from '~/parsers/events/dates';

describe('parsers', () => {
	describe('events', () => {
		describe('dates', () => {
			beforeEach(() => {
				vi.clearAllMocks();
				vi.spyOn(globalThis, 'fetch');
			});

			describe('getDatesFromCard', () => {
				it('should extract dates from full range format', async () => {
					const mockHtml = `
						<div class="event-desc-items">
							<div class="event-desc-item">
								<div class="event-desc-item-value">Sep 12, 2025 - Oct 5, 2025</div>
							</div>
						</div>
					`;

					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					const result = await getEventDatesFromCard(1494);

					expect(result).toMatchObject({
						dateStart: new Date('Sep 12, 2025'),
						dateEnd: new Date('Oct 5, 2025'),
					});
				});

				it('should extract dates from same month range format', async () => {
					const mockHtml = `
						<div class="event-desc-items">
							<div class="event-desc-item">
								<div class="event-desc-item-value">Jun 23 - 27, 2022</div>
							</div>
						</div>
					`;

					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					const result = await getEventDatesFromCard(1234);

					expect(result).toMatchObject({
						dateStart: new Date('Jun 23, 2022'),
						dateEnd: new Date('Jun 27, 2022'),
					});
				});

				it('should extract single date', async () => {
					const mockHtml = `
						<div class="event-desc-items">
							<div class="event-desc-item">
								<div class="event-desc-item-value">Jun 30, 2022</div>
							</div>
						</div>
					`;

					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					const result = await getEventDatesFromCard(1234);

					expect(result).toMatchObject({
						dateStart: new Date('Jun 30, 2022'),
						dateEnd: new Date('Jun 30, 2022'),
					});
				});

				it('should handle TBD date format', async () => {
					const mockHtml = `
						<div class="event-desc-items">
							<div class="event-desc-item">
								<div class="event-desc-item-value">Jan 15 - TBD</div>
							</div>
						</div>
					`;

					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					const result = await getEventDatesFromCard(1234);

					expect(result.dateStart).toBeInstanceOf(Date);
					expect(result.dateEnd).toBeNull();
				});

				it('should return null dates when date element is missing', async () => {
					const mockHtml = '<div></div>';

					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					await expect(getEventDatesFromCard(1234)).rejects.toThrow(
						'No date element found in card',
					);
				});

				it('should throw error when fetch fails', async () => {
					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response('', {
							status: 404,
						}),
					);

					await expect(getEventDatesFromCard(1234)).rejects.toThrow(
						'Failed to fetch event page',
					);
				});
			});
		});
	});
});
