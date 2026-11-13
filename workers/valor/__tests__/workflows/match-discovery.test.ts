import { introspectWorkflowInstance } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { server } from '#/tests/mocks/server.ts';

// Selection/dispatch logic is covered in detail by `utils/matches.test.ts`
// (which spies `MATCH_TRACKER.createBatch` directly). These tests assert the
// `MatchDiscoveryWorkflow` wiring — that each step runs end to end on the schedule.
describe('MatchDiscoveryWorkflow', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('runs all steps and completes when nothing matches', async () => {
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html('<html><body></body></html>'),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html('<html><body></body></html>'),
			),
		);

		await using instance = await introspectWorkflowInstance(
			env.MATCH_DISCOVERY,
			'test-match-discovery-empty',
		);

		await env.MATCH_DISCOVERY.create({
			id: 'test-match-discovery-empty',
		});

		await instance.waitForStatus('complete');
		const output = await instance.getOutput();
		expect(output).toBeUndefined();
	});

	it('errors when the events fetch fails', async () => {
		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html('upstream error', { status: 503 }),
			),
		);

		await using instance = await introspectWorkflowInstance(
			env.MATCH_DISCOVERY,
			'test-match-discovery-error',
		);
		await instance.modify(async (m) => {
			await m.disableRetryDelays();
		});

		await env.MATCH_DISCOVERY.create({
			id: 'test-match-discovery-error',
		});

		await instance.waitForStatus('errored');
		const error = await instance.getError();
		expect(error.message).toMatch(/503/);
	});
});
