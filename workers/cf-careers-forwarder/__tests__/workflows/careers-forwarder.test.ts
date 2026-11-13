import { introspectWorkflowInstance } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vite-plus/test';

import { IGNORED_KEY, SEEN_KEY } from '#/lib/state.ts';
import { greenhouseJobsFixture } from '#/tests/fixtures/greenhouse-jobs.ts';
import { server } from '#/tests/mocks/server.ts';

const JOBS_ENDPOINT = 'https://boards-api.greenhouse.io/v1/boards/cloudflare/jobs';
const DISCORD_ENDPOINT = 'https://discord.com/api/v10/channels/:channelId/messages';

interface DiscordMessageBody {
	embeds: Array<{
		title: string;
	}>;
}

/**
 * Registers the Greenhouse + Discord mocks, capturing every posted role title
 */
function mockUpstreams(): {
	posted: Array<string>;
} {
	const posted: Array<string> = [];
	server.use(
		http.get(JOBS_ENDPOINT, () => HttpResponse.json(greenhouseJobsFixture)),
		http.post(DISCORD_ENDPOINT, async ({ request }) => {
			const payload = (await request.json()) as DiscordMessageBody;
			posted.push(payload.embeds[0]?.title ?? '');
			return HttpResponse.json({ id: '1' });
		}),
	);

	return {
		posted,
	};
}

describe('CareersForwarderWorkflow', () => {
	beforeEach(async () => {
		await env.CAREERS_STATE.delete(SEEN_KEY);
		await env.CAREERS_STATE.delete(IGNORED_KEY);
	});

	it('notifies new Trust & Safety London roles and records them as seen', async () => {
		const { posted } = mockUpstreams();

		await using instance = await introspectWorkflowInstance(
			env.CAREERS_FORWARDER,
			'run-new',
		);
		await env.CAREERS_FORWARDER.create({ id: 'run-new' });
		await instance.waitForStatus('complete');

		expect(posted).toEqual(['Litigation Counsel', 'Trust & Safety Analyst']);

		const seen = await env.CAREERS_STATE.get(SEEN_KEY, 'json');
		expect(seen).toEqual(['1001', '1005']);
	});

	it('does not re-notify roles already seen on a later run', async () => {
		const first = mockUpstreams();
		await using a = await introspectWorkflowInstance(
			env.CAREERS_FORWARDER,
			'run-seed',
		);
		await env.CAREERS_FORWARDER.create({ id: 'run-seed' });
		await a.waitForStatus('complete');
		expect(first.posted).toHaveLength(2);

		const second = mockUpstreams();
		await using b = await introspectWorkflowInstance(
			env.CAREERS_FORWARDER,
			'run-again',
		);
		await env.CAREERS_FORWARDER.create({ id: 'run-again' });
		await b.waitForStatus('complete');

		expect(second.posted).toEqual([]);
	});

	it('never notifies a role the user has ignored', async () => {
		await env.CAREERS_STATE.put(IGNORED_KEY, JSON.stringify(['1001']));
		const { posted } = mockUpstreams();

		await using instance = await introspectWorkflowInstance(
			env.CAREERS_FORWARDER,
			'run-ignored',
		);
		await env.CAREERS_FORWARDER.create({ id: 'run-ignored' });
		await instance.waitForStatus('complete');

		expect(posted).toEqual(['Trust & Safety Analyst']);

		const seen = await env.CAREERS_STATE.get(SEEN_KEY, 'json');
		expect(seen).toEqual(['1005']);
	});
});
