import { describe, expect, test } from 'bun:test';

import { getCompletedEvents, getUpcomingEvents } from '~/parser';

describe('parser', () => {
	describe('completed events', () => {
		test('should fetch and parse completed events', async () => {
			const events = await getCompletedEvents();

			expect(events).toBeInstanceOf(Array);
			expect(events.length).toBeGreaterThanOrEqual(0);
		});

		test('should have valid event structure', async () => {
			const events = await getCompletedEvents();

			expect(events.length).toBeGreaterThanOrEqual(0);

			if (events.length > 0) {
				const [event] = events;

				expect(event).toBeDefined();
				expect(event).toMatchObject({
					dates: expect.any(String),
					prize: expect.any(String),
					region: expect.any(String),
					status: expect.any(String),
				});

				expect(event.thumbnailUrl).toBeTypeOf('string');
				expect(event.thumbnailUrl).toMatch(/^https?:\/\//);

				expect(event.title).toBeTypeOf('string');
				expect(event.title.length).toBeGreaterThan(0);

				expect(event.url).toBeTypeOf('string');
				expect(event.url).toMatch(/^https?:\/\//);
			}
		});
	});

	describe('upcoming events', () => {
		test('should fetch and parse upcoming events', async () => {
			const events = await getUpcomingEvents();

			expect(events).toBeInstanceOf(Array);
		});

		test('should have valid event structure', async () => {
			const events = await getUpcomingEvents();

			if (events.length > 0) {
				const [event] = events;

				expect(event).toBeDefined();
				expect(event).toMatchObject({
					dates: expect.any(String),
					prize: expect.any(String),
					region: expect.any(String),
					status: expect.any(String),
				});

				expect(event.thumbnailUrl).toBeTypeOf('string');
				expect(event.thumbnailUrl).toMatch(/^https?:\/\//);

				expect(event.title).toBeTypeOf('string');
				expect(event.title.length).toBeGreaterThan(0);

				expect(event.url).toBeTypeOf('string');
				expect(event.url).toMatch(/^https?:\/\//);
			}
		});
	});
});
