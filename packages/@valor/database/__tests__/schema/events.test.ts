import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { describe, expect, it } from 'vitest';
import { events } from '~/schema/events';

const config = getTableConfig(events);

describe('events table', () => {
	it('is named `events`', () => {
		expect(config.name).toBe('events');
	});

	it('has `id` as primary key', () => {
		const id = config.columns.find((c) => c.name === 'id');
		expect(id?.primary).toBe(true);
	});

	it('requires `title` and `url`', () => {
		const title = config.columns.find((c) => c.name === 'title');
		const url = config.columns.find((c) => c.name === 'url');
		expect(title?.notNull).toBe(true);
		expect(url?.notNull).toBe(true);
	});

	it('stores optional date_start/date_end as text', () => {
		const start = config.columns.find((c) => c.name === 'date_start');
		const end = config.columns.find((c) => c.name === 'date_end');
		expect(start?.notNull).toBe(false);
		expect(end?.notNull).toBe(false);
	});

	it('includes timestamp columns `created_at` and `updated_at`', () => {
		expect(config.columns.find((c) => c.name === 'created_at')).toBeDefined();
		expect(config.columns.find((c) => c.name === 'updated_at')).toBeDefined();
	});
});
