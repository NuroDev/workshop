import { describe, expect, test } from 'bun:test';

import { parseCompletedEvents } from '../src/index';

describe('events', () => {
	test('should parse completed events from valid HTML', () => {
		const html = `
			<div class="wf-label mod-large mod-completed">Completed</div>
			<div>
				<a class="wf-card event-item" href="/event/123">
					<div class="event-item-thumb">
						<img src="//example.com/thumb.png" />
					</div>
					<div class="event-item-title">Test Event</div>
					<div class="event-item-desc-item mod-dates">Jan 1 - Jan 5<span>child text</span></div>
					<div class="event-item-desc-item mod-prize">$100,000<span>child text</span></div>
					<div class="event-item-desc-item mod-location">
						<i class="flag mod-us"></i>
					</div>
					<div class="event-item-desc-item-status">Completed</div>
				</a>
			</div>
		`;

		const events = parseCompletedEvents(html);

		expect(events).toHaveLength(1);
		expect(events[0]).toMatchObject({
			title: 'Test Event',
			dates: 'Jan 1 - Jan 5',
			prize: '$100,000',
			region: 'us',
			status: 'Completed',
			thumbnailUrl: 'https://example.com/thumb.png',
			url: 'https://www.vlr.gg/event/123',
		});
	});

	test('should return empty array when no completed events found', () => {
		const html = '<div></div>';

		const events = parseCompletedEvents(html);

		expect(events).toHaveLength(0);
	});

	test('should handle missing optional fields gracefully', () => {
		const html = `
			<div class="wf-label mod-large mod-completed">Completed</div>
			<div>
				<a class="wf-card event-item" href="/event/456">
					<div class="event-item-title">Minimal Event</div>
					<div class="event-item-desc-item mod-dates"></div>
					<div class="event-item-desc-item mod-prize"></div>
					<div class="event-item-desc-item mod-location"></div>
					<div class="event-item-desc-item-status"></div>
				</a>
			</div>
		`;

		const events = parseCompletedEvents(html);

		expect(events).toHaveLength(1);
		expect(events[0]).toMatchObject({
			title: 'Minimal Event',
			dates: '',
			prize: '',
			region: '',
			status: '',
			thumbnailUrl: '',
			url: 'https://www.vlr.gg/event/456',
		});
	});

	test('should parse multiple completed events', () => {
		const html = `
			<div class="wf-label mod-large mod-completed">Completed</div>
			<div>
				<a class="wf-card event-item" href="/event/1">
					<div class="event-item-title">Event 1</div>
					<div class="event-item-desc-item mod-dates">Jan 1</div>
					<div class="event-item-desc-item mod-prize">$50k</div>
					<div class="event-item-desc-item mod-location">
						<i class="flag mod-eu"></i>
					</div>
					<div class="event-item-desc-item-status">Done</div>
				</a>
				<a class="wf-card event-item" href="/event/2">
					<div class="event-item-title">Event 2</div>
					<div class="event-item-desc-item mod-dates">Feb 1</div>
					<div class="event-item-desc-item mod-prize">$75k</div>
					<div class="event-item-desc-item mod-location">
						<i class="flag mod-kr"></i>
					</div>
					<div class="event-item-desc-item-status">Complete</div>
				</a>
			</div>
		`;

		const events = parseCompletedEvents(html);

		expect(events).toHaveLength(2);
		expect(events[0].title).toBe('Event 1');
		expect(events[0].region).toBe('eu');
		expect(events[1].title).toBe('Event 2');
		expect(events[1].region).toBe('kr');
	});

	test('should handle thumbnail URLs with https protocol', () => {
		const html = `
			<div class="wf-label mod-large mod-completed">Completed</div>
			<div>
				<a class="wf-card event-item" href="/event/789">
					<div class="event-item-thumb">
						<img src="https://example.com/full-url.png" />
					</div>
					<div class="event-item-title">HTTPS Event</div>
					<div class="event-item-desc-item mod-dates"></div>
					<div class="event-item-desc-item mod-prize"></div>
					<div class="event-item-desc-item mod-location"></div>
					<div class="event-item-desc-item-status"></div>
				</a>
			</div>
		`;

		const events = parseCompletedEvents(html);

		expect(events).toHaveLength(1);
		expect(events[0].thumbnailUrl).toBe('https://example.com/full-url.png');
	});
});
