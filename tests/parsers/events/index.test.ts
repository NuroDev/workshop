import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EVENTS_LIST_FIXTURE } from '@/fixtures/html/events-list';
import { logger } from '~/logger';
import { parseEventsPage } from '~/parsers/events';
import * as datesModule from '~/parsers/events/dates';
import { parseHtml } from '~/utils/dom';

describe('parsers', () => {
	describe('events', () => {
		describe('parseEvents', () => {
			beforeEach(() => {
				vi.spyOn(datesModule, 'getEventDatesFromCard').mockImplementation(
					async (id: number) => {
						const mockDates: Record<
							number,
							{ dateStart: Date; dateEnd: Date | null }
						> = {
							2049: {
								dateStart: new Date('2025-08-15'),
								dateEnd: new Date('2025-08-24'),
							},
							1923: {
								dateStart: new Date('2024-06-11'),
								dateEnd: new Date('2024-06-25'),
							},
							1755: {
								dateStart: new Date('2023-04-15'),
								dateEnd: new Date('2023-07-23'),
							},
							2100: {
								dateStart: new Date('2025-02-01'),
								dateEnd: new Date('2025-02-16'),
							},
							1888: {
								dateStart: new Date('2024-03-09'),
								dateEnd: new Date('2024-06-08'),
							},
						};

						return (
							mockDates[id] || {
								dateStart: new Date('2024-01-01'),
								dateEnd: new Date('2024-01-31'),
							}
						);
					},
				);
			});

			it('should parse multiple events from HTML fixture', async () => {
				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const result = await parseEventsPage('vct', doc);

				expect(result).toHaveLength(5);
				expect(result[0]).toMatchObject({
					id: 2049,
					title: 'VCT 2025: Champions',
					url: 'https://www.vlr.gg/event/2049/vct-2025-champions',
					logo: 'https://owcdn.net/img/65f6c8a9b5a3e.png',
					status: 'upcoming',
					tier: 'vct',
					regionCode: 'us',
					regionName: 'United States',
					prize: null,
				});
			});

			it('should extract correct data from all events', async () => {
				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const result = await parseEventsPage('vct', doc);

				expect(result[0]).toMatchObject({
					id: 2049,
					title: 'VCT 2025: Champions',
					regionCode: 'us',
					status: 'upcoming',
				});
				expect(result[1]).toMatchObject({
					id: 1923,
					title: 'VCT 2024: Masters Tokyo',
					regionCode: 'jp',
					status: 'completed',
				});
				expect(result[2]).toMatchObject({
					id: 1755,
					title: 'Champions Tour 2023: EMEA League',
					regionCode: 'eu',
					status: 'ongoing',
				});
			});

			it('should handle protocol-relative URLs in logos', async () => {
				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const result = await parseEventsPage('vct', doc);

				expect(result[0]).toMatchObject({
					logo: 'https://owcdn.net/img/65f6c8a9b5a3e.png',
				});
				expect(result[2]).toMatchObject({
					logo: 'https://static.vlr.gg/event-emea.webp',
				});
				expect(result[4]).toMatchObject({
					logo: 'https://owcdn.net/img/americas-2024.png',
				});
			});

			it('should handle absolute URLs in logos', async () => {
				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const result = await parseEventsPage('vct', doc);

				expect(result[1]).toMatchObject({
					logo: 'https://vlr.gg/images/events/masters-tokyo.png',
				});
				expect(result[3]).toMatchObject({
					logo: 'https://cdn.example.com/pacific-logo.png?v=2',
				});
			});

			it('should apply correct tier to all events', async () => {
				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const vctResult = await parseEventsPage('vct', doc);
				expect(vctResult.every((event) => event.tier === 'vct')).toBe(true);

				const vclResult = await parseEventsPage('vcl', doc);
				expect(vclResult.every((event) => event.tier === 'vcl')).toBe(true);
			});

			it('should set prize to null when no prize is present', async () => {
				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const result = await parseEventsPage('vct', doc);

				expect(result.every((event) => event.prize === null)).toBe(true);
			});

			it('should fetch dates for each event', async () => {
				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const result = await parseEventsPage('vct', doc);

				expect(result[0]).toMatchObject({
					dateStart: new Date('2025-08-15'),
					dateEnd: new Date('2025-08-24'),
				});
				expect(result[1]).toMatchObject({
					dateStart: new Date('2024-06-11'),
					dateEnd: new Date('2024-06-25'),
				});

				expect(datesModule.getEventDatesFromCard).toHaveBeenCalledTimes(5);
				expect(datesModule.getEventDatesFromCard).toHaveBeenCalledWith(2049);
				expect(datesModule.getEventDatesFromCard).toHaveBeenCalledWith(1923);
			});

			it('should handle date fetching errors gracefully', async () => {
				const loggerErrorSpy = vi
					.spyOn(logger.parsers.events, 'error')
					.mockImplementation(() => {});

				vi.spyOn(datesModule, 'getEventDatesFromCard').mockRejectedValueOnce(
					new Error('Failed to fetch dates'),
				);

				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const result = await parseEventsPage('vct', doc);

				expect(result).toHaveLength(5);
				expect(result[0]).toMatchObject({
					dateStart: null,
					dateEnd: null,
				});
				expect(loggerErrorSpy).toHaveBeenCalledWith(
					'Error fetching dates for event ID 2049:',
					expect.any(Error),
				);

				loggerErrorSpy.mockRestore();
			});

			it('should return empty array when no event cards found', async () => {
				const html = '<html><body><div>No events</div></body></html>';
				const doc = parseHtml(html);

				const result = await parseEventsPage('vct', doc);

				expect(result).toEqual([]);
			});

			it('should handle different region codes correctly', async () => {
				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const result = await parseEventsPage('vct', doc);

				expect(result[0]).toMatchObject({
					regionCode: 'us',
					regionName: 'United States',
				});
				expect(result[1]).toMatchObject({
					regionCode: 'jp',
					regionName: 'Japan',
				});
				expect(result[2]).toMatchObject({
					regionCode: 'eu',
					regionName: 'Europe',
				});
				expect(result[3]).toMatchObject({
					regionCode: 'kr',
					regionName: 'South Korea',
				});
				expect(result[4]).toMatchObject({
					regionCode: 'br',
					regionName: 'Brazil',
				});
			});

			it('should handle all event statuses', async () => {
				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const result = await parseEventsPage('vct', doc);

				const statuses = result.map((event) => event.status);
				expect(statuses).toContain('upcoming');
				expect(statuses).toContain('ongoing');
				expect(statuses).toContain('completed');
			});

			it('should convert relative event URLs to absolute', async () => {
				const doc = parseHtml(EVENTS_LIST_FIXTURE);

				const result = await parseEventsPage('vct', doc);
				for (const event of result) {
					expect(event.url).toMatch(/^https:\/\/www\.vlr\.gg\/event\/\d+\/.+$/);
				}
			});
		});
	});
});
