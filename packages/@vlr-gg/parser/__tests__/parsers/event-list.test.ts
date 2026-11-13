import { describe, expect, it } from 'vite-plus/test';

import { parseEvents } from '#/parsers/events.ts';
import EVENT_LIST_HTML from '#/tests/fixtures/html/event-list.html?raw';
import type { ParsedEventsItem } from '#/types/events.ts';

describe('parseEvents', () => {
	it('should parse event list items', () => {
		const result = parseEvents(EVENT_LIST_HTML);
		expect(result.isOk()).toBe(true);

		const items = result.unwrap();
		expect(items).toHaveLength(3);

		const [first, second, third] = items as [
			ParsedEventsItem,
			ParsedEventsItem,
			ParsedEventsItem,
		];

		expect(first).toMatchObject({
			id: 2787,
			prize: { currency: 'USD', value: 67091 },
			region: 'br',
			slug: 'challengers-2026-brazil-gamers-club-stage-1',
			status: 'ongoing',
			title: 'Challengers 2026: Brazil Gamers Club Stage 1',
		});
		expect(first.dates).not.toBeNull();
		expect('start' in first.dates!).toBe(true);
		if ('start' in first.dates!) {
			expect(first.dates.start).toBeInstanceOf(Date);
			expect(first.dates.end).toBeInstanceOf(Date);
			expect(first.dates.start.getMonth()).toBe(0); // Jan
			expect(first.dates.start.getDate()).toBe(28);
			expect(first.dates.end.getMonth()).toBe(2); // Mar
			expect(first.dates.end.getDate()).toBe(30);
		}
		expect(first.logo).toContain('owcdn.net');
		expect(first.url).toContain('/event/2787/');

		expect(second).toMatchObject({
			id: 2844,
			region: 'dk',
			status: 'upcoming',
			title: 'Denmark National League Spring 2026',
		});
		expect(second.dates).not.toBeNull();
		expect('start' in second.dates!).toBe(true);
		if ('start' in second.dates!) {
			expect(second.dates.start.getMonth()).toBe(0); // Jan
			expect(second.dates.end.getMonth()).toBe(3); // Apr
		}

		expect(third).toMatchObject({
			id: 2700,
			prize: { currency: 'USD', value: 500000 },
			region: 'th',
			status: 'completed',
			title: 'Champions Tour 2025: Masters Bangkok',
		});
	});

	it('should return empty array for HTML with no events', () => {
		const result = parseEvents('<div>No events</div>');
		expect(result.isOk()).toBe(true);
		expect(result.unwrap()).toHaveLength(0);
	});
});
