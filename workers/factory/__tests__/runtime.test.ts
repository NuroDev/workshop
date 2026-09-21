import { createHmac } from 'node:crypto';

import { reset, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { testClient } from 'hono/testing';
import * as v from 'valibot';
import { afterEach, expect, it } from 'vitest';

import app from '../src/app';
import type { FactoryState } from '../src/contracts';
import { ConfigSchema } from '../src/schemas/config';
import { github } from './utils/network';

const client = testClient(app, env);

afterEach(async () => {
	await reset();
});

// Flue's channel erases its route schema, so signed webhook smoke tests use the built entrypoint.
it('persists a signed delivery, runs the real Flue DO alarm, and updates one summary', async () => {
	github.config = v.parse(ConfigSchema, {
		pullRequests: {
			enabled: true,
		},
	});

	const body = JSON.stringify({
		action: 'opened',
		installation: {
			id: 1,
		},
		pull_request: {
			number: 2,
		},
		repository: {
			id: 3,
			name: 'repo',
			owner: {
				login: 'owner',
			},
		},
	});
	const options = {
		body,
		headers: {
			'content-type': 'application/json',
			'x-github-delivery': 'runtime-1',
			'x-github-event': 'pull_request',
			'x-hub-signature-256': `sha256=${createHmac('sha256', 'test-secret').update(body).digest('hex')}`,
		},
		method: 'POST',
	} satisfies RequestInit;
	const firstResponse = await exports.default.fetch(
		'https://factory.test/channels/github/webhook',
		options,
	);

	expect(firstResponse.status).toBe(202);

	const stub = env.FLUE_FACTORY_AGENT.getByName('repo-3-issue-2');
	await runDurableObjectAlarm(stub);
	await expect.poll(() => github.comments.length).toBe(1);

	expect(github.comments[0]?.body).toContain('future iteration');
	expect(github.comments[0]?.body).toContain('AI-generated');

	const secondResponse = await exports.default.fetch(
		'https://factory.test/channels/github/webhook',
		options,
	);

	expect(secondResponse.status).toBe(202);

	await stub.upsertSummaryComment();

	expect(github.comments).toHaveLength(1);

	await runInDurableObject(stub, async (_instance, state) => {
		const stored = await state.storage.get<FactoryState>('factory');
		expect(stored?.seen).toEqual(['runtime-1']);
		expect(stored?.event?.origin).toBe('https://factory.test');
		expect(stored?.commentId).toBe(1);
		expect(stored?.queue).toEqual([]);
	});
});

it('serves R2 bearer downloads only before expiry, with attachment and no-store headers', async () => {
	const token = 'a'.repeat(32);
	await env.REPRODUCTIONS.put(`reproductions/${token}`, 'archive', {
		customMetadata: { expiresAt: String(Date.now() + 60_000), issueNumber: '1234' },
	});
	const response = await client.reproductions[':token'].$get({ param: { token } });

	expect(response.status).toBe(200);
	expect(response.headers.get('cache-control')).toBe('private, no-store');
	expect(response.headers.get('content-disposition')).toBe(
		'attachment; filename="reproduction-1234.tar.gz"',
	);

	const text = await response.text();
	expect(text).toBe('archive');

	await env.REPRODUCTIONS.put(`reproductions/${token}`, 'archive', {
		customMetadata: {
			expiresAt: String(Date.now() - 1),
		},
	});

	const withTokenResponse = await client.reproductions[':token'].$get({
		param: {
			token,
		},
	});
	expect(withTokenResponse.status).toBe(404);

	const invalidTokenResponse = await client.reproductions[':token'].$get({
		param: {
			token: 'b'.repeat(32),
		},
	});
	expect(invalidTokenResponse.status).toBe(404);

	const notATokenResponse = await client.reproductions[':token'].$get({
		param: {
			token: 'not-a-token',
		},
	});
	expect(notATokenResponse.status).toBe(400);
});

it('deletes expired reproduction objects through the issue agent RPC', async () => {
	const key = `reproductions/${'c'.repeat(32)}`;
	await env.REPRODUCTIONS.put(key, 'archive');

	const stub = env.FLUE_FACTORY_AGENT.getByName('repo-3-issue-2');
	await stub.expireReproduction({
		expiresAt: Date.now() - 1,
		key,
		url: 'https://factory.test/reproduction',
	});

	const head = await env.REPRODUCTIONS.head(key);
	expect(head).toBeNull();
});

it('returns 400 for signed malformed JSON through the built Hono middleware', async () => {
	const body = '{';
	const response = await exports.default.fetch(
		'https://factory.test/channels/github/webhook',
		{
			body,
			headers: {
				'content-type': 'application/json',
				'x-github-delivery': 'malformed-1',
				'x-github-event': 'issues',
				'x-hub-signature-256': `sha256=${createHmac('sha256', 'test-secret').update(body).digest('hex')}`,
			},
			method: 'POST',
		},
	);
	expect(response.status).toBe(400);
});

it('keeps legacy downloads usable and rejects unsafe issue metadata', async () => {
	const token = 'd'.repeat(32);
	await env.REPRODUCTIONS.put(`reproductions/${token}`, 'archive', {
		customMetadata: { expiresAt: String(Date.now() + 60_000) },
	});

	const legacy = await client.reproductions[':token'].$get({
		param: {
			token,
		},
	});
	expect(legacy.status).toBe(200);
	expect(legacy.headers.get('content-disposition')).toBe(
		'attachment; filename="reproduction.tar.gz"',
	);

	await legacy.text();
	await env.REPRODUCTIONS.put(`reproductions/${token}`, 'archive', {
		customMetadata: {
			expiresAt: String(Date.now() + 60_000),
			issueNumber: '../bad',
		},
	});

	const { status } = await client.reproductions[':token'].$get({
		param: {
			token,
		},
	});
	expect(status).toBe(404);
});
