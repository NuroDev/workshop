import { gzipSync } from 'node:zlib';

import { reset } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import * as v from 'valibot';
import { afterEach, expect, it, vi } from 'vitest';

import { uploadReproduction } from '../src/artifacts';
import type { Job } from '../src/contracts';
import { ReproductionUploadError } from '../src/errors';
import { getJobSandbox } from '../src/sandbox';
import { ConfigSchema } from '../src/schemas/config';

let archiveChunks: Array<Uint8Array> = [];

vi.mock('../src/sandbox', () => ({
	getJobSandbox: vi.fn(),
}));
vi.mock('@cloudflare/sandbox', () => ({
	async *streamFile() {
		yield* archiveChunks;
	},
}));

const job = {
	action: 'reproduce',
	actor: 'writer',
	baseSha: 'a'.repeat(40),
	body: 'Issue',
	config: v.parse(ConfigSchema, {
		issues: {
			reproduction: { enabled: true, upload: { enabled: true, retentionDays: 2 } },
		},
	}),
	defaultBranch: 'main',
	delivery: 'artifact-1',
	fingerprint: 'fingerprint',
	installationId: 1,
	number: 2,
	origin: 'https://factory.test',
	owner: 'owner',
	repo: 'repo',
	repositoryId: 3,
	startedAt: Date.now(),
	title: 'Issue',
} satisfies Job;

afterEach(async () => {
	await reset();
	vi.restoreAllMocks();
});

it('schedules deletion before upload and persists bounded bytes with expiry metadata', async () => {
	archiveChunks = [gzipSync('reproduction fixture')];

	const readFileStream = vi.fn();
	vi.mocked(getJobSandbox).mockResolvedValue({ readFileStream } as unknown as Awaited<
		ReturnType<typeof getJobSandbox>
	>);

	const scheduleDeletion = vi.fn(async () => {
		expect(readFileStream).not.toHaveBeenCalled();
	});

	const result = await uploadReproduction(job, scheduleDeletion);
	expect(result.isOk()).toBe(true);
	if (!result.isOk()) return;

	expect(scheduleDeletion).toHaveBeenCalledWith(result.value);
	expect(readFileStream).toHaveBeenCalledWith('/workspace/reproduction.tar.gz');
	expect(result.value.url).toMatch(
		/^https:\/\/factory\.test\/reproductions\/[a-f0-9]{32}$/,
	);
	expect(result.value.expiresAt - Date.now()).toBeCloseTo(2 * 86_400_000, -3);

	const object = await env.REPRODUCTIONS.get(result.value.key);

	expect(object?.customMetadata).toEqual({
		expiresAt: String(result.value.expiresAt),
		issueNumber: '2',
	});
	expect(new Uint8Array(await object!.arrayBuffer())).toEqual(
		new Uint8Array(archiveChunks[0]!),
	);
});

it.each(['oversized', 'invalid', 'missing'] as const)(
	'returns a safe error for an %s archive without uploading',
	async (kind) => {
		archiveChunks =
			kind === 'oversized'
				? [new Uint8Array(10 * 1024 * 1024 + 1)]
				: [new Uint8Array([1, 2])];

		const readFileStream =
			kind === 'missing'
				? vi.fn().mockRejectedValue(new Error('private file contents'))
				: vi.fn();
		vi.mocked(getJobSandbox).mockResolvedValue({
			readFileStream,
		} as unknown as Awaited<ReturnType<typeof getJobSandbox>>);

		const result = await uploadReproduction(job, vi.fn());
		expect(result.isErr()).toBe(true);

		if (result.isErr()) {
			expect(ReproductionUploadError.is(result.error)).toBe(true);
			expect(result.error.cause).toBeInstanceOf(Error);
			expect(result.error.message).not.toContain('private file contents');
			if (kind !== 'missing') {
				expect(result.error.cause).toMatchObject({ _tag: 'InvalidArchiveError' });
			}
		}

		const { objects } = await env.REPRODUCTIONS.list();
		expect(objects).toHaveLength(0);
	},
);
