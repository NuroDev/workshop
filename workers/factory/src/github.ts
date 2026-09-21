import { Buffer } from 'node:buffer';

import { createAppAuth } from '@octokit/auth-app';
import { Octokit } from '@octokit/rest';
import { env } from 'cloudflare:workers';
import * as v from 'valibot';

import type { FactoryEvent } from './contracts';
import { GitHubError } from './errors';
import { ConfigSchema, type FactoryConfig } from './schemas/config';
import {
	AppSchema,
	LabelSchema,
	CommentSchema,
	PermissionSchema,
	ConfigFileSchema,
} from './schemas/github';

function createClient(token?: string): Octokit {
	const client = new Octokit({
		auth: token,
		request: { redirect: 'manual' },
		userAgent: 'software-factory',
	});
	client.hook.before('request', (options) => {
		options.headers['x-github-api-version'] = '2026-03-10';
		options.request.signal = AbortSignal.timeout(30_000);
	});
	client.hook.error('request', (error) => {
		if ('status' in error && typeof error.status === 'number') {
			throw new GitHubError(error.status);
		}

		throw error;
	});

	return client;
}

/** Use official App authentication, restricting every installation token to one repository. */
export async function createGitHub(event: FactoryEvent): Promise<Octokit> {
	const auth = createAppAuth({
		appId: env.GITHUB_APP_ID,
		privateKey: env.GITHUB_APP_PRIVATE_KEY.replaceAll('\\n', '\n'),
		request: createClient().request,
	});

	const { token } = await auth({
		installationId: event.installationId,
		repositoryIds: [event.repositoryId],
		type: 'installation',
	});

	const client = createClient(token);
	client.request = client.request.defaults({
		owner: event.owner,
		repo: event.repo,
	});

	return client;
}

/** Discover the installed App's bot identity using an App JWT. */
export async function getBotLogin(): Promise<string> {
	const auth = createAppAuth({
		appId: env.GITHUB_APP_ID,
		privateKey: env.GITHUB_APP_PRIVATE_KEY.replaceAll('\\n', '\n'),
	});

	const { token } = await auth({
		type: 'app',
	});
	const { data } = await createClient(token).rest.apps.getAuthenticated();

	return `${v.parse(AppSchema, data).slug}[bot]`;
}

/** Validate GitHub data before it enters the durable coordinator. */
export async function requestGitHub<T>(
	client: Octokit,
	schema: v.GenericSchema<unknown, T>,
	options: { url: string; method?: 'GET' | 'POST' | 'PATCH'; data?: unknown },
): Promise<T> {
	const response = await client.request({
		method: 'GET',
		...options,
	});

	return v.parse(schema, response.status === 204 ? undefined : response.data);
}

/** Fetch every label page through Octokit's pagination support. */
export async function getLabels(
	client: Octokit,
): Promise<Array<v.InferOutput<typeof LabelSchema>>> {
	return v.parse(
		v.array(LabelSchema),
		await client.paginate(
			client.request.defaults({
				method: 'GET',
				per_page: 100,
				url: '/repos/{owner}/{repo}/labels',
			}),
		),
	);
}

/** Fetch all issue comments for summary recovery. */
export async function getComments(
	client: Octokit,
	number: number,
): Promise<Array<v.InferOutput<typeof CommentSchema>>> {
	return v.parse(
		v.array(CommentSchema),
		await client.paginate(
			client.request.defaults({
				issue_number: number,
				method: 'GET',
				per_page: 100,
				url: '/repos/{owner}/{repo}/issues/{issue_number}/comments',
			}),
		),
	);
}

/** Check effective repository write permission, including custom repository roles. */
export async function hasWriteAccess(client: Octokit, login: string): Promise<boolean> {
	const permission = await requestGitHub(client, PermissionSchema, {
		url: `/repos/{owner}/{repo}/collaborators/${encodeURIComponent(login)}/permission`,
	});
	return (
		permission.user?.permissions?.push === true ||
		['admin', 'maintain', 'write'].includes(permission.permission)
	);
}

/** Read opt-in configuration from the supplied default-branch reference. */
export async function getConfig(
	client: Octokit,
	ref: string,
): Promise<FactoryConfig | null> {
	try {
		const file = await requestGitHub(client, ConfigFileSchema, {
			url: `/repos/{owner}/{repo}/contents/.github/factory.json?ref=${encodeURIComponent(ref)}`,
		});
		return v.parse(
			ConfigSchema,
			JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')),
		);
	} catch (error) {
		if (GitHubError.is(error) && error.status === 404) return null;
		throw error;
	}
}
