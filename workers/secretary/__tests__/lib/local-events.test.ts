import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { findLocalEvents, getLocalEventId } from '../../src/lib/local-events';

const FIXED_NOW = new Date('2026-08-08T12:00:00.000Z');

afterEach(() => {
	vi.restoreAllMocks();
});

describe('findLocalEvents', () => {
	it('localizes web search and returns valid events within the 14-day window', async () => {
		const run = vi.spyOn(env.AI, 'run').mockResolvedValue({
			choices: [
				{
					message: {
						content: JSON.stringify([
							{
								date: '2026-08-10',
								description: 'An evening market with local food stalls.',
								location: 'Market Square, Hitchin',
								price: 'Free',
								time: '18:00',
								title: 'Summer evening market',
								url: 'https://example.com/market?utm_source=test',
							},
							{
								date: '2026-08-10',
								description: 'The same event from another search result.',
								location: 'Market Square, Hitchin',
								price: 'Free',
								time: '18:00',
								title: 'Summer evening market duplicate',
								url: 'https://example.com/market',
							},
							{
								date: '2026-08-30',
								description: 'Outside the configured search window.',
								location: 'Bedford',
								price: null,
								time: null,
								title: 'Later event',
								url: 'https://example.com/later',
							},
						]),
					},
				},
			],
		});

		const events = await findLocalEvents(env.AI, FIXED_NOW);

		expect(events).toHaveLength(1);
		expect(events[0]?.title).toBe('Summer evening market');
		expect(run).toHaveBeenCalledWith(
			'alibaba/qwen3.5-397b-a17b',
			expect.objectContaining({
				enable_search: true,
				messages: [
					expect.objectContaining({
						content: expect.stringMatching(
							/Stotfold, Bedfordshire[\s\S]*2026-08-22/,
						),
					}),
				],
			}),
			expect.objectContaining({
				gateway: expect.objectContaining({ id: 'default', skipCache: true }),
			}),
		);
	});
});

describe('getLocalEventId', () => {
	it('ignores tracking parameters but keeps the occurrence date', () => {
		const event = {
			date: '2026-08-10',
			description: 'Market',
			location: 'Hitchin',
			price: null,
			time: null,
			title: 'Market',
			url: 'https://example.com/event?utm_campaign=test&ticket=1#details',
		};

		expect(getLocalEventId(event)).toBe(
			'2026-08-10:https://example.com/event?ticket=1',
		);
	});
});
