import { Buffer } from 'node:buffer';
import { gzipSync } from 'node:zlib';

import { getSandbox } from '@cloudflare/sandbox';
import type * as SandboxModule from '@cloudflare/sandbox';
import { dispatch } from '@flue/runtime';
import type {
	CloudflareAgentLike,
	GeneratedDurableObjectClass,
} from '@flue/runtime/cloudflare';
import { reset } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw';
import * as v from 'valibot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Classification, FactoryEvent, FactoryState } from '../src/contracts';
import { extendFactory } from '../src/coordinator';
import { digest } from '../src/sandbox';
import { ConfigSchema } from '../src/schemas/config';
import { SUMMARY_MARKER } from '../src/utils/summary';
import { github, network } from './utils/network';

// Only agent execution and the container are replaced; GitHub, preview, upload and R2 are real code.
vi.mock('@flue/runtime', () => ({ dispatch: vi.fn() }));
vi.mock('../src/agents/factory.agent', () => ({ Factory: function Factory() {} }));
vi.mock('@cloudflare/sandbox', async (importOriginal) => ({
	...(await importOriginal<typeof SandboxModule>()),
	getSandbox: vi.fn(),
}));

const sandbox = {
	destroy: vi.fn(),
	readFile: vi.fn(),
	readFileStream: vi.fn(),
};

const event = {
	action: 'classify',
	actor: null,
	delivery: 'event-1',
	installationId: 1,
	number: 2,
	origin: 'https://factory.test',
	owner: 'owner',
	repo: 'repo',
	repositoryId: 3,
} satisfies FactoryEvent;

const classification = {
	actionability: 'actionable',
	ignore: false,
	labels: [
		{ confidence: 'high', evidence: 'Explicit failure report', name: 'bug' },
		{ confidence: 'low', evidence: 'Possible component clue', name: 'invented' },
		{ confidence: 'medium', evidence: 'Duplicate suggestion', name: 'bug' },
	],
	needsReproduction: true,
	reason: 'A concrete failure',
	summary: 'Expected A; observed B',
	type: 'Bug',
} satisfies Classification;

let stored: FactoryState | undefined;
const schedule = vi.fn();

class FakeBase {
	protected env = env;
	protected ctx = {
		storage: {
			get: async () => structuredClone(stored),
			put: async (_key: string, value: FactoryState) => {
				stored = structuredClone(value);
			},
		},
	};
	schedule = schedule;
}

function createCoordinator(): InstanceType<ReturnType<typeof extendFactory>> {
	const Coordinator = extendFactory(
		FakeBase as unknown as GeneratedDurableObjectClass<CloudflareAgentLike, Env>,
	);
	return new Coordinator({} as DurableObjectState, env);
}

beforeEach(() => {
	vi.clearAllMocks();
	stored = undefined;
	vi.mocked(getSandbox).mockReturnValue(
		sandbox as unknown as ReturnType<typeof getSandbox>,
	);
	sandbox.readFile.mockResolvedValue({ content: 'export const fixed = true;' });
});

afterEach(async () => {
	await reset();
});

describe('durable issue coordination', () => {
	it('deduplicates deliveries, serializes attempts, and reuses one comment', async () => {
		const coordinator = createCoordinator();

		await Promise.all([coordinator.ingest(event), coordinator.ingest(event)]);

		expect(stored?.queue).toHaveLength(1);

		await coordinator.drain();
		await coordinator.ingest({ ...event, delivery: 'event-2' });
		await coordinator.drain();

		expect(dispatch).toHaveBeenCalledTimes(1);

		await coordinator.submitClassification(event.delivery, classification);
		await coordinator.drain();

		expect(dispatch).toHaveBeenCalledTimes(2);
		expect(github.comments).toHaveLength(1);
		expect(stored?.classification?.labels).toEqual([classification.labels[0]]);
		expect(
			github.mutations.filter((mutation) => mutation.method === 'POST'),
		).toHaveLength(1);
	});

	it('only applies issue labels and actual issue types when toggled on', async () => {
		github.config = v.parse(ConfigSchema, {
			issues: {
				applyLabels: true,
				applyType: true,
			},
		});

		const coordinator = createCoordinator();
		await coordinator.ingest(event);
		await coordinator.drain();
		await coordinator.submitClassification(event.delivery, classification);

		expect(github.mutations).toContainEqual({
			body: { labels: ['bug'] },
			method: 'POST',
			path: '/repos/owner/repo/issues/2/labels',
		});
		expect(github.mutations).toContainEqual({
			body: { type: 'Bug' },
			method: 'PATCH',
			path: '/repos/owner/repo/issues/2',
		});
	});

	it('honors commands.enabled even for writers while allowing automatic triage', async () => {
		github.config = v.parse(ConfigSchema, {
			commands: {
				enabled: false,
			},
		});

		const coordinator = createCoordinator();
		await coordinator.ingest({
			...event,
			actor: 'writer',
		});
		await coordinator.drain();

		expect(dispatch).not.toHaveBeenCalled();

		await coordinator.ingest({
			...event,
			delivery: 'automatic-1',
		});
		await coordinator.drain();
		expect(dispatch).toHaveBeenCalledTimes(1);
	});

	it('denies reproduction without both writer permission and an enabled feature', async () => {
		const coordinator = createCoordinator();

		await coordinator.ingest({ ...event, action: 'reproduce', actor: 'writer' });
		await coordinator.drain();

		expect(dispatch).not.toHaveBeenCalled();

		github.config = v.parse(ConfigSchema, {
			issues: {
				reproduction: {
					enabled: true,
				},
			},
		});
		github.permission = 'read';
		await coordinator.ingest({
			...event,
			action: 'reproduce',
			actor: 'reader',
			delivery: 'event-2',
		});
		await coordinator.drain();

		expect(dispatch).not.toHaveBeenCalled();
		expect(github.comments).toHaveLength(0);
	});

	it('rechecks permissions and issue text before applying agent results', async () => {
		github.config = v.parse(ConfigSchema, {
			issues: {
				applyLabels: true,
			},
		});

		const coordinator = createCoordinator();
		await coordinator.ingest({ ...event, actor: 'writer' });
		await coordinator.drain();
		github.permission = 'read';

		await expect(
			coordinator.submitClassification(event.delivery, classification),
		).rejects.toMatchObject({
			_tag: 'JobError',
			message: expect.stringContaining('changed'),
		});

		github.permission = 'write';
		github.title = 'Edited issue';
		await expect(
			coordinator.submitClassification(event.delivery, classification),
		).rejects.toMatchObject({
			_tag: 'JobError',
			message: expect.stringContaining('changed'),
		});
		expect(
			github.mutations.some((mutation) => mutation.path.endsWith('/labels')),
		).toBe(false);
	});

	it('requires successful current reproduction before a fix and queues an automatic fix once', async () => {
		github.config = v.parse(ConfigSchema, {
			issues: {
				fix: {
					enabled: true,
				},
				reproduction: {
					enabled: true,
				},
			},
		});

		const coordinator = createCoordinator();

		await coordinator.ingest({
			...event,
			action: 'preview',
			actor: 'writer',
		});
		await coordinator.drain();

		expect(dispatch).not.toHaveBeenCalled();

		await coordinator.ingest({
			...event,
			action: 'reproduce',
			actor: 'writer',
			delivery: 'event-2',
		});
		await coordinator.drain();
		await coordinator.submitReproduction('event-2', {
			evidence: 'node repro.js exits 1 with the reported error',
			status: 'reproduced',
		});
		await coordinator.submitReproduction('event-2', {
			evidence: 'duplicate submit',
			status: 'reproduced',
		});

		expect(stored?.queue).toHaveLength(1);
		expect(stored?.reproduction?.approvedBy).toBe('writer');

		await coordinator.drain();

		expect(stored?.active?.action).toBe('preview');
		expect(dispatch).toHaveBeenCalledTimes(2);
	});

	it('dispatches previews from the default branch with an immutable candidate SHA', async () => {
		github.config = v.parse(ConfigSchema, {
			issues: {
				fix: { enabled: true, publish: true },
				reproduction: { enabled: true },
			},
		});

		const coordinator = createCoordinator();

		await coordinator.ingest({
			...event,
			action: 'reproduce',
			actor: 'writer',
		});
		await coordinator.drain();
		await coordinator.submitReproduction(event.delivery, {
			evidence: 'Confirmed failure',
			status: 'reproduced',
		});
		await coordinator.drain();

		const job = stored?.active;
		if (!job) throw new Error('Expected active fix job');

		const branch = `factory/issue-2-${(await digest(job.delivery)).slice(0, 12)}`;
		network.use(
			http.get(
				'https://api.github.com/repos/owner/repo/git/ref/heads/*',
				() => new HttpResponse(null, { status: 404 }),
			),
			http.get('https://api.github.com/repos/owner/repo/git/commits/:sha', () =>
				HttpResponse.json({ tree: { sha: 'c'.repeat(40) } }),
			),
			http.get('https://api.github.com/repos/owner/repo/git/trees/:sha', () =>
				HttpResponse.json({ tree: [], truncated: false }),
			),
			http.post('https://api.github.com/repos/owner/repo/git/blobs', () =>
				HttpResponse.json({ sha: 'd'.repeat(40) }),
			),
			http.post('https://api.github.com/repos/owner/repo/git/trees', () =>
				HttpResponse.json({ sha: 'e'.repeat(40) }),
			),
			http.post('https://api.github.com/repos/owner/repo/git/commits', () =>
				HttpResponse.json({ sha: 'b'.repeat(40) }),
			),
			http.post('https://api.github.com/repos/owner/repo/git/refs', () =>
				HttpResponse.json({}),
			),
		);
		await coordinator.submitFix(job.delivery, {
			evidence: 'Regression test passes after failing before',
			files: [{ deleted: false, path: 'src/fix.ts' }],
			status: 'fixed',
		});

		expect(github.mutations).toContainEqual({
			body: {
				inputs: {
					branch,
					issue: '2',
					sha: 'b'.repeat(40),
				},
				ref: 'main',
			},
			method: 'POST',
			path: '/repos/owner/repo/actions/workflows/factory-preview.yml/dispatches',
		});
		expect(stored?.preview?.status).toBe('pending');
		expect(stored?.preview?.packages).toEqual([]);
	});

	it('recovers a bot-authored summary after state loss and ignores forged markers', async () => {
		github.comments.push(
			{
				body: SUMMARY_MARKER,
				id: 10,
				user: {
					login: 'attacker',
					type: 'User',
				},
			},
			{
				body: SUMMARY_MARKER,
				id: 11,
				user: {
					login: 'factory[bot]',
					type: 'Bot',
				},
			},
		);
		stored = {
			event,
			queue: [],
			seen: [],
		};

		await createCoordinator().upsertSummaryComment();

		expect(stored?.commentId).toBe(11);
		expect(github.comments).toHaveLength(2);
		expect(github.mutations[0]?.path).toBe('/repos/owner/repo/issues/comments/11');
	});

	it.each([true, false])(
		'keeps reproduction evidence when archive upload succeeds=%s',
		async (success) => {
			github.config = v.parse(ConfigSchema, {
				issues: {
					reproduction: {
						enabled: true,
						upload: {
							enabled: true,
						},
					},
				},
			});

			const archive = gzipSync('reproduction fixture');
			sandbox.readFileStream.mockImplementation(async () => {
				if (!success) throw new Error('Container unavailable');
				const events = [
					{
						encoding: 'base64',
						isBinary: true,
						mimeType: 'application/gzip',
						size: archive.length,
						type: 'metadata',
					},
					{ data: Buffer.from(archive).toString('base64'), type: 'chunk' },
					{ type: 'complete' },
				];
				return new Response(
					events.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join(''),
				).body;
			});

			const coordinator = createCoordinator();

			await coordinator.ingest({
				...event,
				action: 'reproduce',
				actor: 'writer',
			});
			await coordinator.drain();
			await coordinator.submitReproduction(event.delivery, {
				evidence: 'Observed failure',
				status: 'reproduced',
			});

			expect(stored?.reproduction?.status).toBe('reproduced');
			const artifact = stored?.reproduction?.artifact;
			if (success) {
				expect(artifact?.url).toMatch(
					/^https:\/\/factory\.test\/reproductions\/[a-f0-9]{32}$/,
				);
				const object = await env.REPRODUCTIONS.get(artifact!.key);
				expect(new Uint8Array(await object!.arrayBuffer())).toEqual(
					new Uint8Array(archive),
				);
				expect(schedule).toHaveBeenCalledWith(
					new Date(artifact!.expiresAt),
					'expireReproduction',
					artifact,
					expect.any(Object),
				);
			} else expect(artifact).toBeUndefined();
			if (!success) expect(stored?.message).toContain('could not be uploaded');
		},
	);

	it('keeps PR review as a deterministic placeholder without invoking a model', async () => {
		github.config = v.parse(ConfigSchema, {
			pullRequests: {
				enabled: true,
			},
		});

		const coordinator = createCoordinator();
		await coordinator.ingest({
			...event,
			action: 'review',
		});
		await coordinator.drain();

		expect(dispatch).not.toHaveBeenCalled();
		expect(stored?.message).toContain('future iteration');
		expect(github.comments).toHaveLength(1);
	});
});

it.each(['not-reproduced', 'not-applicable', 'blocked'] as const)(
	'does not upload or queue a fix for reproduction outcome %s',
	async (status) => {
		github.config = v.parse(ConfigSchema, {
			issues: {
				fix: { enabled: true },
				reproduction: { enabled: true, upload: { enabled: true } },
			},
		});
		const coordinator = createCoordinator();
		await coordinator.ingest({ ...event, action: 'reproduce', actor: 'writer' });
		await coordinator.drain();
		await coordinator.submitReproduction(event.delivery, {
			evidence: 'Observed outcome and next step',
			status,
		});
		expect(stored?.reproduction?.status).toBe(status);
		expect(stored?.queue).toEqual([]);
		expect(sandbox.readFileStream).not.toHaveBeenCalled();
		expect(stored?.reproduction?.artifact).toBeUndefined();
	},
);
