import { env } from 'cloudflare:workers';
import { HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test';

import { runToCompletion, runToError } from '#/tests/helpers/workflow.ts';
import { mockDiscord } from '#/tests/mocks/discord.mock.ts';
import { mockGreenhouse, mockGreenhouseResponse } from '#/tests/mocks/greenhouse.mock.ts';

const SEEN_IDS_KEY = 'seen-job-ids';

async function readSeenIds(): Promise<string | null> {
	return env.CAREERS_STATE.get(SEEN_IDS_KEY);
}

beforeEach(async () => {
	await env.CAREERS_STATE.delete(SEEN_IDS_KEY);
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('a new role', () => {
	it('is announced in the channel and remembered', async ({ expect }) => {
		mockGreenhouse([
			{
				id: 8_472_724,
				title: ' Senior Manager UK Public Policy ',
			},
		]);
		const discord = mockDiscord();

		const output = await runToCompletion();
		expect(output).toEqual(['8472724']);
		expect(discord.requests).toEqual([
			{
				authorization: 'Bot test-token',
				body: {
					components: [
						{
							components: [
								{
									label: 'Open listing',
									style: 5,
									type: 2,
									url: 'https://boards.greenhouse.io/cloudflare/jobs/8472724',
								},
								{
									custom_id: 'ignore:8472724',
									label: 'Ignore',
									style: 4,
									type: 2,
								},
							],
							type: 1,
						},
					],
					embeds: [
						{
							color: 0xf6821f,
							fields: [
								{
									inline: true,
									name: 'Department',
									value: 'Legal, Policy, Trust & Safety',
								},
								{
									inline: true,
									name: 'Office',
									value: 'London, United Kingdom',
								},
							],
							footer: {
								text: 'Cloudflare Careers · Trust & Safety · London',
							},
							title: 'Senior Manager UK Public Policy',
							url: 'https://boards.greenhouse.io/cloudflare/jobs/8472724',
						},
					],
					enforce_nonce: true,
					nonce: '8472724',
				},
				channelId: '123456789',
			},
		]);

		const seenIds = await readSeenIds();
		expect(seenIds).toBe('["8472724"]');
	});

	it('with several offices is announced once, with all of them', async ({ expect }) => {
		mockGreenhouse([
			{
				id: 1,
				offices: ['Austin, TX', 'London, United Kingdom', 'Washington, DC'],
			},
		]);
		const discord = mockDiscord();

		await runToCompletion();
		expect(discord.requests).toHaveLength(1);
		expect(discord.requests).toHaveProperty(
			'[0].body.embeds[0].fields[1].value',
			'Austin, TX, London, United Kingdom, Washington, DC',
		);
	});

	it('is added to the ids that are already remembered', async ({ expect }) => {
		await env.CAREERS_STATE.put(SEEN_IDS_KEY, '["1"]');
		mockGreenhouse([
			{
				id: 1,
			},
			{
				id: 2,
			},
		]);
		const discord = mockDiscord();

		const output = await runToCompletion();
		expect(output).toEqual(['2']);
		expect(discord.acceptedRoleIds).toEqual(['2']);

		const seenIds = await readSeenIds();
		expect(seenIds).toBe('["1","2"]');
	});

	it('is not announced again by the next run', async ({ expect }) => {
		mockGreenhouse([
			{
				id: 1,
			},
		]);
		const discord = mockDiscord();

		await runToCompletion();
		const output = await runToCompletion();
		expect(output).toEqual([]);
		expect(discord.acceptedRoleIds).toEqual(['1']);
	});
});

describe('a seen list that fails to save', () => {
	it('is saved again without announcing the role again', async ({ expect }) => {
		mockGreenhouse([
			{
				id: 1,
			},
		]);
		const discord = mockDiscord();
		const put = vi
			.spyOn(env.CAREERS_STATE, 'put')
			.mockRejectedValueOnce(new Error('KV is down'));

		const output = await runToCompletion();
		expect(output).toEqual(['1']);
		expect(put).toHaveBeenCalledTimes(2);
		expect(discord.acceptedRoleIds).toEqual(['1']);

		const seenIds = await readSeenIds();
		expect(seenIds).toBe('["1"]');
	});
});

describe('the filter', () => {
	it.for([
		{
			department: 'Trust and Safety',
			name: '`Trust and Safety`',
			office: 'London, United Kingdom',
		},
		{
			department: 'TRUST  &  SAFETY Operations',
			name: 'any case and spacing',
			office: 'LONDON',
		},
		{
			department: 'Trust & Safety',
			name: '`London, UK`',
			office: 'London, UK',
		},
	])('accepts $name', async ({ department, office }, { expect }) => {
		mockGreenhouse([
			{
				department,
				id: 1,
				offices: [office],
			},
		]);
		const discord = mockDiscord();

		await runToCompletion();
		expect(discord.acceptedRoleIds).toEqual(['1']);
	});

	it.for([
		{
			department: 'Legal, Policy, Trust & Safety',
			name: 'a Trust & Safety role with no London office',
			office: 'Austin, TX',
		},
		{
			department: 'Field Sales',
			name: 'a London role in another department',
			office: 'London, United Kingdom',
		},
	])('rejects $name', async ({ department, office }, { expect }) => {
		mockGreenhouse([
			{
				department,
				id: 1,
				offices: [office],
			},
		]);
		const discord = mockDiscord();

		const output = await runToCompletion();
		expect(output).toEqual([]);
		expect(discord.requests).toEqual([]);

		const seenIds = await readSeenIds();
		expect(seenIds).toBeNull();
	});
});

describe('a role that Discord fails to accept', () => {
	it('is retried until it is announced once', async ({ expect }) => {
		mockGreenhouse([
			{
				id: 1,
			},
		]);
		const discord = mockDiscord(({ count }) => count <= 2);

		const output = await runToCompletion();
		expect(output).toEqual(['1']);
		expect(discord.requests).toHaveLength(3);
		expect(discord.acceptedRoleIds).toEqual(['1']);
	});

	it('errors the run without holding back the others, and is announced by the next run', async ({
		expect,
	}) => {
		mockGreenhouse([
			{
				id: 1,
			},
			{
				id: 2,
			},
			{
				id: 3,
			},
		]);

		const failing = mockDiscord(({ roleId }) => roleId === '2');
		const error = await runToError();
		// The local engine hides the message of a `NonRetryableError`.
		expect(error).toContain('NonRetryableError');
		expect(failing.acceptedRoleIds.toSorted()).toEqual(['1', '3']);

		const seenIds = await readSeenIds();
		expect(seenIds).toBe('["1","3"]');

		const recovered = mockDiscord();
		const output = await runToCompletion();
		expect(output).toEqual(['2']);
		expect(recovered.acceptedRoleIds).toEqual(['2']);
	});

	it('is not retried when Discord refuses it for good', async ({ expect }) => {
		mockGreenhouse([
			{
				id: 1,
			},
			{
				id: 2,
			},
		]);

		const refusing = mockDiscord(({ roleId }) => roleId === '2', 403);
		const error = await runToError();
		expect(error).toContain('NonRetryableError');
		expect(refusing.requests.map(({ body }) => body.nonce).toSorted()).toEqual([
			'1',
			'2',
		]);

		const seenIds = await readSeenIds();
		expect(seenIds).toBe('["1"]');
	});
});

describe('a run that cannot tell which roles are new', () => {
	it.for([
		{
			name: 'is down',
			reason: 'HTTP 503',
			respond: () =>
				new HttpResponse(null, {
					status: 503,
				}),
		},
		{
			name: 'answers with an unexpected shape',
			reason: 'failed validation',
			respond: () =>
				HttpResponse.json({
					jobs: [],
				}),
		},
	])('errors when Greenhouse $name', async ({ reason, respond }, { expect }) => {
		mockGreenhouseResponse(respond);
		const discord = mockDiscord();

		const error = await runToError();
		expect(error).toContain(reason);
		expect(discord.requests).toEqual([]);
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
			stored: '{"1":true}',
		},
	])('errors when the seen list $name', async ({ reason, stored }, { expect }) => {
		await env.CAREERS_STATE.put(SEEN_IDS_KEY, stored);
		mockGreenhouse([
			{
				id: 1,
			},
		]);
		const discord = mockDiscord();

		const error = await runToError();
		expect(error).toContain(reason);
		expect(discord.requests).toEqual([]);

		const seenIds = await readSeenIds();
		expect(seenIds).toBe(stored);
	});
});
