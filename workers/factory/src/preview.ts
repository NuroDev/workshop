import type { Octokit } from '@octokit/rest';
import * as v from 'valibot';

import type { Fix, Job, Preview } from './contracts';
import { GitHubError, InvalidFixError } from './errors';
import { createGitHub, requestGitHub } from './github';
import { digest, getJobSandbox } from './sandbox';
import {
	CheckRunsSchema,
	CommitSchema,
	PackagesSchema,
	RefSchema,
	ShaSchema,
	TreeSchema,
	UnknownSchema,
} from './schemas/github';

/** Generated fixes cannot change CI, Git internals, or escape the checkout. */
export function isAllowedFixPath(path: string): boolean {
	return (
		path.length > 0 &&
		// Reject control bytes at the sandbox-to-GitHub trust boundary.
		// oxlint-disable-next-line no-control-regex
		!/[\x00-\x1f\\]/.test(path) &&
		path
			.split('/')
			.every(
				(part) =>
					part !== '' &&
					part !== '.' &&
					part !== '..' &&
					!['.git', '.github'].includes(part.toLowerCase()),
			)
	);
}

/** Build a commit through the Git API, never by giving a sandbox push credentials. */
export async function createFixPreview(job: Job, fix: Fix): Promise<Preview> {
	if (
		!fix.files.length ||
		fix.files.some((file) => !isAllowedFixPath(file.path)) ||
		new Set(fix.files.map((file) => file.path)).size !== fix.files.length
	) {
		throw new InvalidFixError({
			message: 'Invalid fix file paths.',
		});
	}

	const github = await createGitHub(job);

	const branch = `factory/issue-${job.number}-${(await digest(job.delivery)).slice(0, 12)}`;
	const existing = await requestGitHub(github, RefSchema, {
		url: `/repos/{owner}/{repo}/git/ref/heads/${branch}`,
	}).catch((error: unknown) => {
		if (GitHubError.is(error) && error.status === 404) return null;
		throw error;
	});
	if (existing)
		return {
			branch,
			delivery: job.delivery,
			packages: [],
			sha: existing.object.sha,
			startedAt: Date.now(),
			status: 'ready',
		};

	const base = await requestGitHub(github, CommitSchema, {
		url: `/repos/{owner}/{repo}/git/commits/${job.baseSha}`,
	});
	const baseTree = await requestGitHub(github, TreeSchema, {
		url: `/repos/{owner}/{repo}/git/trees/${base.tree.sha}?recursive=1`,
	});
	if (baseTree.truncated) {
		throw new InvalidFixError({
			message: 'Repository tree is too large to validate safely.',
		});
	}

	const sandbox = await getJobSandbox(job);
	const tree = new Array<{
		path: string;
		mode: '100644' | '100755';
		type: 'blob';
		sha: string | null;
	}>();
	let total = 0;
	for (const file of fix.files) {
		const original = baseTree.tree.find((entry) => entry.path === file.path);
		if (original && !['100644', '100755'].includes(original.mode)) {
			throw new InvalidFixError({
				message: 'Only regular text files can be changed.',
			});
		}

		const mode = original?.mode === '100755' ? '100755' : '100644';
		if (file.deleted) {
			tree.push({
				mode,
				path: file.path,
				sha: null,
				type: 'blob',
			});
			continue;
		}

		const { content } = await sandbox.readFile(`/workspace/repo/${file.path}`);
		total += new TextEncoder().encode(content).byteLength;
		if (total > 1_000_000 || content.includes('\0')) {
			throw new InvalidFixError({
				message: 'Fix exceeds the 1 MiB text-file limit.',
			});
		}

		const blob = await requestGitHub(github, ShaSchema, {
			data: {
				content,
				encoding: 'utf-8',
			},
			method: 'POST',
			url: `/repos/{owner}/{repo}/git/blobs`,
		});
		tree.push({
			mode,
			path: file.path,
			sha: blob.sha,
			type: 'blob',
		});
	}

	const newTree = await requestGitHub(github, ShaSchema, {
		data: { base_tree: base.tree.sha, tree },
		method: 'POST',
		url: `/repos/{owner}/{repo}/git/trees`,
	});
	if (newTree.sha === base.tree.sha) {
		throw new InvalidFixError({
			message: 'Agent submitted an empty fix.',
		});
	}

	const commit = await requestGitHub(github, ShaSchema, {
		data: {
			message: `fix: candidate for issue #${job.number}`,
			parents: [job.baseSha],
			tree: newTree.sha,
		},
		method: 'POST',
		url: `/repos/{owner}/{repo}/git/commits`,
	});
	await requestGitHub(github, UnknownSchema, {
		data: {
			ref: `refs/heads/${branch}`,
			sha: commit.sha,
		},
		method: 'POST',
		url: `/repos/{owner}/{repo}/git/refs`,
	});

	return {
		branch,
		delivery: job.delivery,
		packages: [],
		sha: commit.sha,
		startedAt: Date.now(),
		status: 'ready',
	};
}

/** Workflow results are untrusted even when they come from GitHub Actions. */
export function parsePreviewPackages(summary: string): Preview['packages'] {
	try {
		const json = /```json\s*\n([\s\S]*?)```/.exec(summary)?.[1] ?? summary;
		return v.parse(PackagesSchema, JSON.parse(json)).packages;
	} catch {
		return [];
	}
}

/** Poll only the expected app's check attached to the exact candidate commit. */
export async function readPreview(github: Octokit, preview: Preview): Promise<Preview> {
	const result = await requestGitHub(github, CheckRunsSchema, {
		url: `/repos/{owner}/{repo}/commits/${preview.sha}/check-runs?check_name=factory%2Fpreview-release&filter=latest&per_page=100`,
	});

	const check = result.check_runs.find(
		(entry) =>
			entry.app?.slug === 'github-actions' &&
			entry.head_sha === preview.sha &&
			entry.status === 'completed',
	);
	if (!check)
		return Date.now() - preview.startedAt > 30 * 60_000
			? { ...preview, status: 'failed' }
			: preview;

	const packages = parsePreviewPackages(check.output.summary ?? '');
	return {
		...preview,
		packages: check.conclusion === 'success' ? packages : [],
		status:
			check.conclusion === 'success' && packages.length ? 'published' : 'failed',
	};
}
