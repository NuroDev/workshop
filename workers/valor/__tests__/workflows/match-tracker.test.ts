import { introspectWorkflowInstance } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import MATCH_DETAIL_HTML from '../../../../packages/@vlr-gg/parser/__tests__/fixtures/html/match-detail.html?raw';
import { server } from '../mocks/server';

// Match ID present in the parser fixture (parses with status: 'completed').
const COMPLETED_MATCH_ID = 608883;

// Minimal HTML the parser will accept as a `live` match scheduled at
// `scheduledEastern` (a `YYYY-MM-DD HH:MM:SS` string in US Eastern time —
// VLR.gg's `data-utc-ts` attribute is mislabeled and contains Eastern, not UTC).
function liveMatchHtml(scheduledEastern: string): string {
	return `
		<!DOCTYPE html><html><body>
			<div class="match-header">
				<div class="match-header-vs">
					<a class="match-header-link mod-1" href="/team/1/team-a/"><div class="wf-title-med">Team A</div></a>
					<div class="match-header-vs-score">
						<div class="match-header-vs-score">
							<div class="js-spoiler"><span>0</span><span class="match-header-vs-score-colon">:</span><span>0</span></div>
						</div>
						<div class="match-header-vs-note mod-live">live</div>
					</div>
					<a class="match-header-link mod-2" href="/team/2/team-b/"><div class="wf-title-med">Team B</div></a>
				</div>
				<div class="match-header-date">
					<div class="moment-tz-convert" data-utc-ts="${scheduledEastern}"></div>
				</div>
			</div>
		</body></html>
	`;
}

describe('MatchTrackerWorkflow', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('completes immediately for an already-completed match', async () => {
		server.use(
			http.get(`https://www.vlr.gg/${COMPLETED_MATCH_ID}`, () =>
				HttpResponse.html(MATCH_DETAIL_HTML),
			),
		);

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-completed',
		);

		await env.MATCH_TRACKER.create({
			id: 'test-completed',
			params: { matchId: COMPLETED_MATCH_ID },
		});

		await instance.waitForStatus('complete');
		const output = (await instance.getOutput()) as {
			data: { id: number } | null;
			status: string;
		};

		expect(output.status).toBe('complete');
		expect(output.data?.id).toBe(COMPLETED_MATCH_ID);
	});

	it('errors out when the upstream fetch returns a non-OK status', async () => {
		server.use(
			http.get(`https://www.vlr.gg/${COMPLETED_MATCH_ID}`, () =>
				HttpResponse.html('upstream error', { status: 503 }),
			),
		);

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-fetch-error',
		);
		await instance.modify(async (m) => {
			await m.disableRetryDelays();
		});

		await env.MATCH_TRACKER.create({
			id: 'test-fetch-error',
			params: { matchId: COMPLETED_MATCH_ID },
		});

		await instance.waitForStatus('errored');
		const error = await instance.getError();
		expect(error.message).toMatch(/503/);
	});

	it('exits with status `stale` when a live match is scheduled long ago', async () => {
		const matchId = 999_001;
		// Long past — well over the 1-day stale threshold
		server.use(
			http.get(`https://www.vlr.gg/${matchId}`, () =>
				HttpResponse.html(liveMatchHtml('2024-01-01 12:00:00')),
			),
		);

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-stale',
		);

		await env.MATCH_TRACKER.create({
			id: 'test-stale',
			params: { matchId },
		});

		await instance.waitForStatus('complete');
		const output = (await instance.getOutput()) as {
			data: null;
			status: string;
		};

		expect(output.status).toBe('stale');
		expect(output.data).toBeNull();
	});
});
