import { describe, expect, it } from 'vite-plus/test';

import { parseEvent } from '#/parsers/event.ts';
import EVENT_DETAIL_HTML from '#/tests/fixtures/html/event-detail.html?raw';

describe('parseEvent', () => {
	it('should parse event detail page', () => {
		const result = parseEvent(EVENT_DETAIL_HTML, 2787);
		expect(result.isOk()).toBe(true);

		const event = result.unwrap();

		expect(event).toMatchObject({
			id: 2787,
			prize: {
				currency: 'USD',
				local: { currency: 'BRL', value: 405000 },
				value: 67091,
			},
			region: 'br',
			title: 'Challengers 2026: Brazil Gamers Club Stage 1',
		});
		expect(event.dates).not.toBeNull();
		expect('start' in event.dates!).toBe(true);
		if ('start' in event.dates!) {
			expect(event.dates.start).toBeInstanceOf(Date);
			expect(event.dates.end).toBeInstanceOf(Date);
			expect(event.dates.start).toEqual(new Date('Jan 28, 2026'));
			expect(event.dates.end).toEqual(new Date('Mar 30, 2026'));
		}

		expect(event.logo).toContain('owcdn.net');
		expect(event.subtitle).toContain('Valorant Champions Tour');
		expect(event.url).toBe('https://www.vlr.gg/event/2787');
	});

	it('should parse series info', () => {
		const result = parseEvent(EVENT_DETAIL_HTML, 2787);
		const event = result.unwrap();

		expect(event.series).toMatchObject({
			name: 'Valorant Challengers League 2026',
		});
		expect(event.series?.url).toContain('/series/85/');
	});

	it('should parse stages', () => {
		const result = parseEvent(EVENT_DETAIL_HTML, 2787);
		const event = result.unwrap();

		expect(event.stages).toHaveLength(3);
		expect(event.stages[0]).toMatchObject({
			name: 'Playoffs',
		});
		expect(event.stages[0]?.url).toContain('/playoffs');

		expect(event.stages[1]).toMatchObject({
			name: 'Play-in',
		});
		expect(event.stages[2]).toMatchObject({
			name: 'Regular Phase',
		});
	});

	it('should handle empty HTML gracefully', () => {
		const result = parseEvent('<div></div>', 1234);
		expect(result.isOk()).toBe(true);

		const event = result.unwrap();
		expect(event.id).toBe(1234);
		expect(event.title).toBe('');
		expect(event.stages).toHaveLength(0);
		expect(event.series).toBeNull();
	});
});
