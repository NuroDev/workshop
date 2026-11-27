import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, expect, it, vi, type MockInstance } from 'vite-plus/test';

import { server } from '#/tests/mocks/server.ts';
import { scheduleMatches } from '#/utils/matches.ts';

interface EventFixture {
	id: number;
	slug: string;
	status: 'upcoming' | 'ongoing' | 'completed';
	title: string;
}

function eventsHtml(events: Array<EventFixture>): string {
	const rows = events
		.map(
			(e) => `
			<a class="wf-card mod-flex event-item" href="/event/${e.id}/${e.slug}">
				<div class="event-item-inner">
					<div class="event-item-title">${e.title}</div>
					<div style="display: flex">
						<div class="event-item-desc-item">
							<span class="event-item-desc-item-status mod-${e.status}">${e.status}</span>
							<div class="event-item-desc-item-label">Status</div>
						</div>
					</div>
				</div>
			</a>`,
		)
		.join('');
	return `<html><body><div class="events-container"><div class="events-container-col">${rows}</div></div></body></html>`;
}

interface MatchFixture {
	eventName: string;
	id: number;
	status: 'live' | 'upcoming' | 'completed';
	team1: string | null;
	team2: string | null;
}

function matchesHtml(matches: Array<MatchFixture>): string {
	const rows = matches
		.map((m) => {
			const statusLabel =
				m.status === 'live'
					? 'LIVE'
					: m.status === 'completed'
						? 'Completed'
						: '8:00 PM';
			const team1Block = m.team1
				? `<div class="match-item-vs-team"><div class="match-item-vs-team-name"><div class="text-of">${m.team1}</div></div><div class="match-item-vs-team-score">0</div></div>`
				: `<div class="match-item-vs-team"><div class="match-item-vs-team-name"><div class="text-of">TBD</div></div></div>`;
			const team2Block = m.team2
				? `<div class="match-item-vs-team"><div class="match-item-vs-team-name"><div class="text-of">${m.team2}</div></div><div class="match-item-vs-team-score">0</div></div>`
				: `<div class="match-item-vs-team"><div class="match-item-vs-team-name"><div class="text-of">TBD</div></div></div>`;
			return `
			<a href="/${m.id}/teams-slug" class="wf-module-item match-item">
				<div class="match-item-vs">${team1Block}${team2Block}</div>
				<div class="match-item-eta"><div class="ml mod-${m.status}"><div class="ml-status">${statusLabel}</div></div></div>
				<div class="match-item-event text-of">
					<div class="match-item-event-series text-of">Stage 1</div>
					${m.eventName}
				</div>
			</a>`;
		})
		.join('');
	return `<html><body><div class="wf-card">${rows}</div></body></html>`;
}

function spyCreateBatch(): MockInstance<typeof env.MATCH_TRACKER.createBatch> {
	return vi
		.spyOn(env.MATCH_TRACKER, 'createBatch')
		.mockResolvedValue(
			[] as unknown as Awaited<ReturnType<typeof env.MATCH_TRACKER.createBatch>>,
		);
}

describe('scheduleMatches', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('dispatches only matches whose event is in the tier set', async () => {
		const handler = spyCreateBatch();
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html(
					eventsHtml([
						{
							id: 1,
							slug: 'a',
							status: 'ongoing',
							title: 'VCT 2026: Pacific Stage 1',
						},
					]),
				),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml([
						{
							eventName: 'VCT 2026: Pacific Stage 1',
							id: 100,
							status: 'live',
							team1: 'Sentinels',
							team2: 'Cloud9',
						},
						{
							eventName: 'Challengers 2026: NA Stage 1',
							id: 101,
							status: 'live',
							team1: 'NRG Academy',
							team2: 'Azure Dragon',
						},
					]),
				),
			),
		);

		await scheduleMatches();

		expect(handler).toHaveBeenCalledTimes(1);
		expect(handler).toHaveBeenCalledWith([
			{ id: 'match-100', params: { matchId: 100, tier: 'vct' } },
		]);
	});

	it('skips matches that already have a running tracker', async () => {
		const handler = spyCreateBatch();
		vi.spyOn(env.MATCH_TRACKER, 'get').mockImplementation(async (id) => {
			if (id === 'match-700')
				return {} as Awaited<ReturnType<typeof env.MATCH_TRACKER.get>>;
			throw new Error('instance.not_found');
		});
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html(
					eventsHtml([
						{
							id: 1,
							slug: 'a',
							status: 'ongoing',
							title: 'VCT 2026: Masters',
						},
					]),
				),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml([
						{
							eventName: 'VCT 2026: Masters',
							id: 700,
							status: 'live',
							team1: 'A',
							team2: 'B',
						},
						{
							eventName: 'VCT 2026: Masters',
							id: 701,
							status: 'upcoming',
							team1: 'C',
							team2: 'D',
						},
					]),
				),
			),
		);

		await scheduleMatches();

		expect(handler).toHaveBeenCalledWith([
			{ id: 'match-701', params: { matchId: 701, tier: 'vct' } },
		]);
	});

	it('re-seeds a dead tracker under a suffixed id', async () => {
		const handler = spyCreateBatch();
		vi.spyOn(env.MATCH_TRACKER, 'get').mockImplementation(async (id) => {
			if (id === 'match-700')
				return {
					status: async () => ({ status: 'errored' }),
				} as unknown as Awaited<ReturnType<typeof env.MATCH_TRACKER.get>>;
			throw new Error('instance.not_found');
		});
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html(
					eventsHtml([
						{
							id: 1,
							slug: 'a',
							status: 'ongoing',
							title: 'VCT 2026: Masters',
						},
					]),
				),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml([
						{
							eventName: 'VCT 2026: Masters',
							id: 700,
							status: 'live',
							team1: 'A',
							team2: 'B',
						},
					]),
				),
			),
		);

		await scheduleMatches();

		expect(handler).toHaveBeenCalledWith([
			{ id: 'match-700-r1', params: { matchId: 700, tier: 'vct' } },
		]);
	});

	it('does not re-seed when a previous re-seed is still running', async () => {
		const handler = spyCreateBatch();
		vi.spyOn(env.MATCH_TRACKER, 'get').mockImplementation(async (id) => {
			const statuses: Record<string, string> = {
				'match-700': 'errored',
				'match-700-r1': 'running',
			};
			const status = statuses[String(id)];
			if (!status) throw new Error('instance.not_found');
			return {
				status: async () => ({ status }),
			} as unknown as Awaited<ReturnType<typeof env.MATCH_TRACKER.get>>;
		});
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html(
					eventsHtml([
						{
							id: 1,
							slug: 'a',
							status: 'ongoing',
							title: 'VCT 2026: Masters',
						},
					]),
				),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml([
						{
							eventName: 'VCT 2026: Masters',
							id: 700,
							status: 'live',
							team1: 'A',
							team2: 'B',
						},
					]),
				),
			),
		);

		await scheduleMatches();

		expect(handler).not.toHaveBeenCalled();
	});

	it('gives up re-seeding after every slot has died', async () => {
		const handler = spyCreateBatch();
		vi.spyOn(env.MATCH_TRACKER, 'get').mockImplementation(
			async () =>
				({
					status: async () => ({ status: 'errored' }),
				}) as unknown as Awaited<ReturnType<typeof env.MATCH_TRACKER.get>>,
		);
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html(
					eventsHtml([
						{
							id: 1,
							slug: 'a',
							status: 'ongoing',
							title: 'VCT 2026: Masters',
						},
					]),
				),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml([
						{
							eventName: 'VCT 2026: Masters',
							id: 700,
							status: 'live',
							team1: 'A',
							team2: 'B',
						},
					]),
				),
			),
		);

		await scheduleMatches();

		expect(handler).not.toHaveBeenCalled();
	});

	it('skips matches whose tracker already finished', async () => {
		const handler = spyCreateBatch();
		vi.spyOn(env.MATCH_TRACKER, 'get').mockImplementation(async (id) => {
			if (id === 'match-700')
				return {
					status: async () => ({ status: 'complete' }),
				} as unknown as Awaited<ReturnType<typeof env.MATCH_TRACKER.get>>;
			throw new Error('instance.not_found');
		});
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html(
					eventsHtml([
						{
							id: 1,
							slug: 'a',
							status: 'ongoing',
							title: 'VCT 2026: Masters',
						},
					]),
				),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml([
						{
							eventName: 'VCT 2026: Masters',
							id: 700,
							status: 'live',
							team1: 'A',
							team2: 'B',
						},
					]),
				),
			),
		);

		await scheduleMatches();

		expect(handler).not.toHaveBeenCalled();
	});

	it('drops matches with a TBD team', async () => {
		const handler = spyCreateBatch();
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html(
					eventsHtml([
						{
							id: 1,
							slug: 'a',
							status: 'ongoing',
							title: 'VCT 2026: Masters',
						},
					]),
				),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml([
						{
							eventName: 'VCT 2026: Masters',
							id: 200,
							status: 'upcoming',
							team1: 'Team A',
							team2: null,
						},
					]),
				),
			),
		);

		await scheduleMatches();

		expect(handler).not.toHaveBeenCalled();
	});

	it('drops matches whose status is completed', async () => {
		const handler = spyCreateBatch();
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html(
					eventsHtml([
						{
							id: 1,
							slug: 'a',
							status: 'ongoing',
							title: 'VCT 2026: Masters',
						},
					]),
				),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml([
						{
							eventName: 'VCT 2026: Masters',
							id: 300,
							status: 'completed',
							team1: 'A',
							team2: 'B',
						},
					]),
				),
			),
		);

		await scheduleMatches();

		expect(handler).not.toHaveBeenCalled();
	});

	it('skips events that are completed when building the tier set', async () => {
		const handler = spyCreateBatch();
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html(
					eventsHtml([
						{
							id: 1,
							slug: 'a',
							status: 'completed',
							title: 'VCT 2025: Champions',
						},
					]),
				),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml([
						{
							eventName: 'VCT 2025: Champions',
							id: 400,
							status: 'live',
							team1: 'A',
							team2: 'B',
						},
					]),
				),
			),
		);

		await scheduleMatches();

		expect(handler).not.toHaveBeenCalled();
	});

	it('respects the limit option', async () => {
		const handler = spyCreateBatch();
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html(
					eventsHtml([
						{
							id: 1,
							slug: 'a',
							status: 'ongoing',
							title: 'VCT 2026: Masters',
						},
					]),
				),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml(
						[500, 501, 502, 503].map((id) => ({
							eventName: 'VCT 2026: Masters',
							id,
							status: 'live' as const,
							team1: 'A',
							team2: 'B',
						})),
					),
				),
			),
		);

		await scheduleMatches({ limit: 2 });

		const dispatched = handler.mock.calls[0]?.[0];
		expect(dispatched).toHaveLength(2);
	});

	it('skips the events fetch when tier is null', async () => {
		const handler = spyCreateBatch();
		const eventsHandler = vi.fn(() => HttpResponse.html(eventsHtml([])));
		server.use(
			http.get('https://www.vlr.gg/events', eventsHandler),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchesHtml([
						{
							eventName: 'Anything',
							id: 600,
							status: 'live',
							team1: 'A',
							team2: 'B',
						},
					]),
				),
			),
		);

		await scheduleMatches({ tier: null });

		expect(eventsHandler).not.toHaveBeenCalled();
		expect(handler).toHaveBeenCalledWith([
			{ id: 'match-600', params: { matchId: 600, tier: null } },
		]);
	});

	it('throws when the events endpoint returns a non-OK status', async () => {
		spyCreateBatch();
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html('upstream error', { status: 503 }),
			),
		);

		await expect(scheduleMatches()).rejects.toThrow(/503/);
	});
});
