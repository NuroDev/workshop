import { env, exports } from 'cloudflare:workers';
import { HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test';

import { TrackedReleasesSchema } from '#/schemas/tracked-release.schema.ts';
import type { TrackedRelease } from '#/schemas/tracked-release.schema.ts';
import { buildRelease, buildTracked } from '#/tests/helpers/release.ts';
import { runToCompletion, runToError } from '#/tests/helpers/workflow.ts';
import { mockDiscord } from '#/tests/mocks/discord.mock.ts';
import {
	mockStagedReleases,
	mockStagedResponse,
	mockVersions,
} from '#/tests/mocks/npm.mock.ts';

const TRACKED_RELEASES_KEY = 'tracked-releases';
const VERSION = '@nurodev/vlr-gg/1.2.0';

const OUTCOME_FIELDS = [
	{
		inline: true,
		name: 'Tag',
		value: '`latest`',
	},
	{
		inline: true,
		name: 'Staged by',
		value: 'nurodev',
	},
];

function respondWith(status: number): () => Response {
	return () =>
		new HttpResponse(null, {
			status,
		});
}

async function readTracked(): Promise<Array<TrackedRelease>> {
	const stored = await env.RELEASES_STATE.get(TRACKED_RELEASES_KEY, 'json');
	return TrackedReleasesSchema.parse(stored);
}

async function track(...tracked: Array<TrackedRelease>): Promise<void> {
	await env.RELEASES_STATE.put(TRACKED_RELEASES_KEY, JSON.stringify(tracked));
}

beforeEach(async () => {
	await env.RELEASES_STATE.delete(TRACKED_RELEASES_KEY);
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('a new staged release', () => {
	it('is announced with the commands that settle it, and tracked', async ({
		expect,
	}) => {
		mockStagedReleases([buildRelease()]);
		const discord = mockDiscord();

		await runToCompletion();
		expect(discord.accepted).toEqual([
			{
				color: 0xfee75c,
				fields: [
					...OUTCOME_FIELDS,
					{
						name: 'Approve',
						value: '```\nnpm stage approve stage-1\n```',
					},
					{
						name: 'Reject',
						value: '```\nnpm stage reject stage-1\n```',
					},
				],
				title: '@nurodev/vlr-gg 1.2.0 staged',
				url: 'https://www.npmjs.com/package/@nurodev/vlr-gg',
			},
		]);

		const tracked = await readTracked();
		expect(tracked).toEqual([buildTracked('staged')]);
	});

	it('is announced only once npm has finished validating it', async ({ expect }) => {
		mockStagedReleases([
			buildRelease({
				status: 'validating',
			}),
		]);
		const discord = mockDiscord();

		await runToCompletion();
		expect(discord.accepted).toHaveLength(0);

		mockStagedReleases([buildRelease()]);
		await runToCompletion();
		expect(discord.accepted.map(({ title }) => title)).toEqual([
			'@nurodev/vlr-gg 1.2.0 staged',
		]);
	});

	it('is not announced again while it stays staged', async ({ expect }) => {
		mockStagedReleases([buildRelease()]);
		const discord = mockDiscord();

		await runToCompletion();
		await runToCompletion();
		expect(discord.accepted).toHaveLength(1);

		const tracked = await readTracked();
		expect(tracked).toEqual([buildTracked('staged')]);
	});

	it('is announced when npm leaves out optional fields and adds new ones', async ({
		expect,
	}) => {
		const { actorType: _actorType, shasum: _shasum, ...release } = buildRelease();
		mockStagedReleases([
			{
				...release,
				provenance: true,
				status: 'a status that nobody has seen',
			},
		]);
		const discord = mockDiscord();

		await runToCompletion();
		expect(discord.accepted).toHaveLength(1);
	});

	it('is found on the second page of the list', async ({ expect }) => {
		const releases = Array.from(
			{
				length: 101,
			},
			(_, index) =>
				buildRelease({
					id: `stage-${index}`,
				}),
		);
		await track(
			...releases.slice(0, 100).map(({ id }) =>
				buildTracked('staged', {
					id,
				}),
			),
		);
		const npm = mockStagedReleases(releases);
		const discord = mockDiscord();

		await runToCompletion();
		expect(npm.reads).toBe(2);
		expect(discord.accepted).toHaveLength(1);
		expect(discord.accepted[0]?.fields).toContainEqual({
			name: 'Approve',
			value: '```\nnpm stage approve stage-100\n```',
		});

		const tracked = await readTracked();
		expect(tracked).toHaveLength(101);
	});
});

describe('a release that left the staged list', () => {
	it('is announced as released when its version is public', async ({ expect }) => {
		await track(buildTracked('staged'));
		mockStagedReleases([]);
		mockVersions({
			[VERSION]: 200,
		});
		const discord = mockDiscord();

		await runToCompletion();
		expect(discord.accepted).toEqual([
			{
				color: 0x57f287,
				fields: OUTCOME_FIELDS,
				title: '@nurodev/vlr-gg 1.2.0 released',
				url: 'https://www.npmjs.com/package/@nurodev/vlr-gg/v/1.2.0',
			},
		]);

		const tracked = await readTracked();
		expect(tracked).toEqual([]);
	});

	it('is announced as rejected by the second run that finds it is not public', async ({
		expect,
	}) => {
		await track(buildTracked('staged'));
		mockStagedReleases([]);
		mockVersions();
		const discord = mockDiscord();

		await runToCompletion();
		expect(discord.accepted).toEqual([]);

		const trackedAfterFirstRun = await readTracked();
		expect(trackedAfterFirstRun).toEqual([buildTracked('awaiting-outcome')]);

		await runToCompletion();
		expect(discord.accepted).toEqual([
			{
				color: 0xed4245,
				fields: OUTCOME_FIELDS,
				title: '@nurodev/vlr-gg 1.2.0 rejected',
				url: 'https://www.npmjs.com/package/@nurodev/vlr-gg',
			},
		]);

		const tracked = await readTracked();
		expect(tracked).toEqual([]);
	});

	it('is announced only as released when its version is public one run late', async ({
		expect,
	}) => {
		await track(buildTracked('staged'));
		mockStagedReleases([]);
		mockVersions();
		const discord = mockDiscord();

		await runToCompletion();
		mockVersions({
			[VERSION]: 200,
		});
		await runToCompletion();
		expect(discord.accepted.map(({ title }) => title)).toEqual([
			'@nurodev/vlr-gg 1.2.0 released',
		]);

		const tracked = await readTracked();
		expect(tracked).toEqual([]);
	});

	it('is left as it was when its check fails, without holding back the others', async ({
		expect,
	}) => {
		const unknown = buildTracked('awaiting-outcome', {
			id: 'stage-2',
			version: '2.0.0',
		});
		await track(buildTracked('staged'), unknown);
		mockStagedReleases([]);
		mockVersions({
			'@nurodev/vlr-gg/1.2.0': 200,
			'@nurodev/vlr-gg/2.0.0': 503,
		});
		const discord = mockDiscord();
		const warned = vi.spyOn(console, 'warn').mockReturnValue();

		await runToCompletion();
		expect(discord.accepted.map(({ title }) => title)).toEqual([
			'@nurodev/vlr-gg 1.2.0 released',
		]);

		const tracked = await readTracked();
		expect(tracked).toEqual([unknown]);
		expect(warned).toHaveBeenCalledTimes(1);
	});
});

describe('a post that Discord does not accept', () => {
	it('is retried until it is accepted once', async ({ expect }) => {
		mockStagedReleases([buildRelease()]);
		const discord = mockDiscord((_embed, attempt) =>
			attempt <= 2 ? respondWith(500)() : undefined,
		);

		await runToCompletion();
		expect(discord.attempts).toBe(3);
		expect(discord.accepted).toHaveLength(1);
	});

	it('is not retried when Discord refuses it for good, and is posted by the next run', async ({
		expect,
	}) => {
		mockStagedReleases([
			buildRelease(),
			buildRelease({
				id: 'stage-2',
				version: '2.0.0',
			}),
		]);
		const refusing = mockDiscord(({ title }) =>
			title?.includes('2.0.0') ? respondWith(403)() : undefined,
		);

		const error = await runToError();
		// The local engine hides the message of a `NonRetryableError`.
		expect(error).toContain('NonRetryableError');
		expect(refusing.attempts).toBe(2);

		const tracked = await readTracked();
		expect(tracked).toEqual([buildTracked('staged')]);

		const recovered = mockDiscord();
		await runToCompletion();
		expect(recovered.accepted.map(({ title }) => title)).toEqual([
			'@nurodev/vlr-gg 2.0.0 staged',
		]);
	});

	it('leaves a release with an outcome as it was, for the next run', async ({
		expect,
	}) => {
		await track(buildTracked('awaiting-outcome'));
		mockStagedReleases([]);
		mockVersions();
		mockDiscord(respondWith(403));

		await runToError();

		const trackedAfterFirstRun = await readTracked();
		expect(trackedAfterFirstRun).toEqual([buildTracked('awaiting-outcome')]);

		const recovered = mockDiscord();
		await runToCompletion();
		expect(recovered.accepted.map(({ title }) => title)).toEqual([
			'@nurodev/vlr-gg 1.2.0 rejected',
		]);

		const tracked = await readTracked();
		expect(tracked).toEqual([]);
	});
});

describe('a tracked list that fails to save', () => {
	it('is saved again without announcing the release again', async ({ expect }) => {
		mockStagedReleases([buildRelease()]);
		const discord = mockDiscord();
		vi.spyOn(env.RELEASES_STATE, 'put').mockRejectedValueOnce(
			new Error('KV is down'),
		);

		await runToCompletion();
		expect(discord.accepted).toHaveLength(1);

		const tracked = await readTracked();
		expect(tracked).toEqual([buildTracked('staged')]);
	});
});

describe('a run that cannot tell what changed', () => {
	it.for([
		{
			name: 'is down',
			reason: 'HTTP 503',
			respond: respondWith(503),
		},
		{
			name: 'answers with an unexpected shape',
			reason: 'failed validation',
			respond: () => HttpResponse.json({}),
		},
		{
			name: 'lists fewer versions than it counts',
			reason: 'npm listed 0 of 1 staged versions',
			respond: () =>
				HttpResponse.json({
					items: [],
					total: 1,
				}),
		},
	])(
		'errors and keeps the tracked list when npm $name',
		async ({ reason, respond }, { expect }) => {
			await track(buildTracked('awaiting-outcome'));
			mockStagedResponse(respond);
			const discord = mockDiscord();

			const error = await runToError();
			expect(error).toContain(reason);
			expect(error).not.toContain('test-npm-token');
			expect(discord.attempts).toBe(0);

			const tracked = await readTracked();
			expect(tracked).toEqual([buildTracked('awaiting-outcome')]);
		},
	);

	it('errors without a retry when npm refuses the token', async ({ expect }) => {
		await track(buildTracked('awaiting-outcome'));
		const npm = mockStagedResponse(respondWith(401));
		const discord = mockDiscord();

		await runToError();
		expect(npm.reads).toBe(1);
		expect(discord.attempts).toBe(0);

		const tracked = await readTracked();
		expect(tracked).toEqual([buildTracked('awaiting-outcome')]);
	});

	it.for([
		{
			name: 'is not JSON',
			reason: 'Failed to parse JSON',
			stored: 'not json',
		},
		{
			name: 'has the wrong shape',
			reason: 'JSON failed validation',
			stored: '[{"phase":"staged"}]',
		},
	])('errors when the tracked list $name', async ({ reason, stored }, { expect }) => {
		await env.RELEASES_STATE.put(TRACKED_RELEASES_KEY, stored);
		mockStagedReleases([buildRelease()]);
		const discord = mockDiscord();

		const error = await runToError();
		expect(error).toContain(reason);
		expect(discord.attempts).toBe(0);

		const kept = await env.RELEASES_STATE.get(TRACKED_RELEASES_KEY);
		expect(kept).toBe(stored);
	});
});

describe('a request', () => {
	it('is not found, because the Worker serves nothing', async ({ expect }) => {
		const response = await exports.default.fetch('https://release-notifier.test/');
		expect(response.status).toBe(404);
	});
});
