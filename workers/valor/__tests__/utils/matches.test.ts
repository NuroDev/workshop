import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { scheduleMatches } from '~/utils/matches';

import { server } from '../mocks/server';

function matchListHtml(
	matches: Array<{
		id: number;
		status: string;
		team1: string;
		team2: string;
	}>,
): string {
	const items = matches
		.map(
			(m) => `
			<a class="wf-module-item match-item" href="/${m.id}/team-a-vs-team-b">
				<div class="match-item-time">TBD</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name"><div class="text-of">${m.team1}</div></div>
						<div class="match-item-vs-team-score">0</div>
					</div>
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name"><div class="text-of">${m.team2}</div></div>
						<div class="match-item-vs-team-score">0</div>
					</div>
				</div>
				<div class="ml-status ${m.status === 'live' ? 'mod-live' : ''}">${m.status}</div>
				<div class="ml-eta">TBD</div>
			</a>`,
		)
		.join('');
	return `<html><body><div class="wf-label">Today</div>${items}</body></html>`;
}

describe('scheduleMatches', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('throws when VLR response is unparseable', async () => {
		server.use(
			http.get('https://www.vlr.gg/matches', () => HttpResponse.text('<not-html')),
		);

		await expect(scheduleMatches()).rejects.toThrow();
	});

	it('skips matches with TBD team names', async () => {
		const createBatch = vi
			.spyOn(env.MATCH_TRACKER, 'createBatch')
			.mockResolvedValue(
				[] as unknown as Awaited<
					ReturnType<typeof env.MATCH_TRACKER.createBatch>
				>,
			);

		server.use(
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchListHtml([
						{
							id: 1,
							status: 'live',
							team1: 'TBD',
							team2: 'Team B',
						},
						{
							id: 2,
							status: 'live',
							team1: 'Team A',
							team2: 'tbd',
						},
					]),
				),
			),
		);

		const result = await scheduleMatches();
		expect(result.total).toBe(0);
		expect(createBatch).toHaveBeenCalledWith([]);
	});

	it('caps the number of dispatched workflows at 2', async () => {
		const createBatch = vi
			.spyOn(env.MATCH_TRACKER, 'createBatch')
			.mockResolvedValue(
				[] as unknown as Awaited<
					ReturnType<typeof env.MATCH_TRACKER.createBatch>
				>,
			);

		server.use(
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(
					matchListHtml([
						{
							id: 1,
							status: 'live',
							team1: 'A',
							team2: 'B',
						},
						{
							id: 2,
							status: 'live',
							team1: 'C',
							team2: 'D',
						},
						{
							id: 3,
							status: 'live',
							team1: 'E',
							team2: 'F',
						},
					]),
				),
			),
		);

		const result = await scheduleMatches();
		expect(result.total).toBeLessThanOrEqual(2);
		expect(createBatch).toHaveBeenCalledTimes(1);
	});
});
