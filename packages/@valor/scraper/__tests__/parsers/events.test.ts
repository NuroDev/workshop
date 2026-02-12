import { describe, expect, it } from 'vitest';
import { parseEventList } from '~/parsers/events/index';
import { EVENTS_HTML } from '../fixtures/html/events';

describe('parseEventList', () => {
	it('should parse event list items', () => {
		const result = parseEventList(EVENTS_HTML);
		expect(result.isOk()).toBe(true);

		const items = result._unsafeUnwrap();
		expect(items).toHaveLength(2);

		const first = items[0]!;
		expect(first.id).toBe(2684);
		expect(first.title).toBe('VCT 2026: EMEA Kickoff');
		expect(first.status).toBe('ongoing');
		expect(first.prize).toBe('$0');
		expect(first.dateStart).toBe('Jan 20');
		expect(first.dateEnd).toBe('Feb 15');
		expect(first.region).toBe('de');
		expect(first.logo).toBe('//owcdn.net/img/65ab59620a233.png');
		expect(first.url).toContain('/event/2684/');

		const second = items[1]!;
		expect(second.id).toBe(2682);
		expect(second.title).toBe('VCT 2026: Americas Kickoff');
		expect(second.prize).toBe('$300,000');
		expect(second.region).toBe('us');
	});

	it('should infer tier from title', () => {
		const result = parseEventList(EVENTS_HTML);
		const items = result._unsafeUnwrap();

		// VCT Kickoff → tier S
		expect(items[0]!.tier).toBe('S');
		expect(items[1]!.tier).toBe('S');
	});

	it('should return empty array for HTML with no events', () => {
		const result = parseEventList('<div>No events</div>');
		expect(result.isOk()).toBe(true);
		expect(result._unsafeUnwrap()).toHaveLength(0);
	});
});
