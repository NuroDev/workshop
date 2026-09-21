import { setupNetwork } from '@msw/cloudflare';
import { http, HttpResponse, type HttpResponseResolver } from 'msw';
import * as v from 'valibot';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';

import { ConfigSchema } from '../../src/schemas/config';

const API_BASE_URL = 'https://api.github.com';

interface GitHubComment {
	body: string;
	id: number;
	user: {
		login: string;
		type: string;
	};
}

export const github = {
	comments: [] as Array<GitHubComment>,
	config: v.parse(ConfigSchema, {}),
	mutations: [] as Array<{
		body: unknown;
		method: string;
		path: string;
	}>,
	permission: 'write',
	title: 'Example issue',
};

export const network = setupNetwork();

network.configure({
	onUnhandledFrame: 'error',
});

beforeAll(() => network.enable());

afterAll(() => network.disable());

afterEach(() => network.resetHandlers());

beforeEach(() => {
	github.comments = [];
	github.config = v.parse(ConfigSchema, {});
	github.mutations = [];
	github.permission = 'write';
	github.title = 'Example issue';

	network.use(
		http.get(`${API_BASE_URL}/app`, () =>
			HttpResponse.json({
				slug: 'factory',
			}),
		),
		http.post(`${API_BASE_URL}/app/installations/1/access_tokens`, () =>
			HttpResponse.json({
				expires_at: new Date(Date.now() + 3_600_000).toISOString(),
				permissions: {},
				repository_selection: 'selected',
				token: 'test-token',
			}),
		),
		http.get(`${API_BASE_URL}/repos/owner/repo`, () =>
			HttpResponse.json({
				default_branch: 'main',
				id: 3,
			}),
		),
		http.get(`${API_BASE_URL}/repos/owner/repo/contents/.github/factory.json`, () =>
			HttpResponse.json({
				content: btoa(JSON.stringify(github.config)),
				encoding: 'base64',
				size: 100,
			}),
		),
		http.get(`${API_BASE_URL}/repos/owner/repo/collaborators/:actor/permission`, () =>
			HttpResponse.json({
				permission: github.permission,
			}),
		),
		http.get(`${API_BASE_URL}/repos/owner/repo/commits/:ref`, () =>
			HttpResponse.json({
				sha: 'a'.repeat(40),
			}),
		),
		http.get(`${API_BASE_URL}/repos/owner/repo/issues/2`, () =>
			HttpResponse.json({
				body: 'A bug report',
				state: 'open',
				title: github.title,
			}),
		),
		http.get(`${API_BASE_URL}/repos/owner/repo/issues/2/comments`, () =>
			HttpResponse.json(github.comments),
		),
		http.post(
			`${API_BASE_URL}/repos/owner/repo/issues/2/comments`,
			async ({ request }) => {
				const body = (await request.json()) as { body: string };
				github.mutations.push({
					body,
					method: request.method,
					path: new URL(request.url).pathname,
				});

				const comment = {
					...body,
					id: github.comments.length + 1,
					user: {
						login: 'factory[bot]',
						type: 'Bot',
					},
				} satisfies GitHubComment;
				github.comments.push(comment);
				return HttpResponse.json(comment);
			},
		),
		http.patch(
			`${API_BASE_URL}/repos/owner/repo/issues/comments/:id`,
			async ({ request, params }) => {
				const body = (await request.json()) as { body: string };
				github.mutations.push({
					body,
					method: request.method,
					path: new URL(request.url).pathname,
				});

				const comment = github.comments.find(
					(item) => item.id === Number(params.id),
				);
				if (!comment) return new HttpResponse(null, { status: 404 });

				comment.body = body.body;

				return HttpResponse.json(comment);
			},
		),
		http.get(`${API_BASE_URL}/repos/owner/repo/labels`, () =>
			HttpResponse.json([
				{
					description: 'Bug reports',
					name: 'bug',
				},
			]),
		),
		http.post(`${API_BASE_URL}/repos/owner/repo/issues/2/labels`, recordMutation),
		http.patch(`${API_BASE_URL}/repos/owner/repo/issues/2`, recordMutation),
		http.post(
			`${API_BASE_URL}/repos/owner/repo/actions/workflows/factory-preview.yml/dispatches`,
			recordMutation,
		),
	);
});

const recordMutation: HttpResponseResolver = async ({ request }) => {
	github.mutations.push({
		body: await request.json(),
		method: request.method,
		path: new URL(request.url).pathname,
	});
	return HttpResponse.json({});
};
