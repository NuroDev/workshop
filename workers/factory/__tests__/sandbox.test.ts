import { getSandbox } from '@cloudflare/sandbox';
import { cloudflareSandbox } from '@flue/runtime/cloudflare';
import { reset, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import * as v from 'valibot';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { getObjectName, type Job } from '../src/contracts';
import { createJobSandbox } from '../src/sandbox';
import { ConfigSchema } from '../src/schemas/config';

vi.mock('@cloudflare/sandbox', () => ({ getSandbox: vi.fn() }));
vi.mock('@flue/runtime/cloudflare', () => ({ cloudflareSandbox: vi.fn() }));

const job: Job = {
	action: 'reproduce',
	actor: 'writer',
	baseSha: 'a'.repeat(40),
	body: 'A bug report',
	config: v.parse(ConfigSchema, {}),
	defaultBranch: 'main',
	delivery: 'checkout-1',
	fingerprint: 'issue',
	installationId: 1,
	number: 2,
	origin: 'https://factory.test',
	owner: 'owner',
	repo: 'repo',
	repositoryId: 3,
	startedAt: Date.now(),
	title: 'Issue',
};
const sandbox = {
	exec: vi.fn(),
	exists: vi.fn(),
	gitCheckout: vi.fn(),
	writeFile: vi.fn(),
};
const mount = vi.fn();

beforeEach(async () => {
	vi.resetAllMocks();
	sandbox.exists.mockResolvedValue({ exists: false });
	sandbox.gitCheckout.mockResolvedValue({ success: true });
	sandbox.exec.mockResolvedValue({ stdout: `${job.baseSha}\n`, success: true });
	vi.mocked(getSandbox).mockReturnValue(
		sandbox as unknown as ReturnType<typeof getSandbox>,
	);
	vi.mocked(cloudflareSandbox).mockReturnValue({ createSandbox: mount });
	const stub = env.FLUE_FACTORY_AGENT.getByName(getObjectName(job));
	await runInDurableObject(stub, async (_instance, state) => {
		await state.storage.put('factory', { active: job, queue: [], seen: [] });
	});
});

afterEach(async () => {
	await reset();
});

it('clones without credentials and verifies the approved commit before mounting', async () => {
	await createJobSandbox(job).createSandbox({ id: 'test' });
	expect(sandbox.gitCheckout).toHaveBeenCalledWith(
		'https://github.com/owner/repo.git',
		{
			cloneTimeoutMs: 60_000,
			depth: 1,
			targetDir: '/workspace/repo',
		},
	);
	expect(sandbox.exec).toHaveBeenCalledWith(
		`git -C /workspace/repo fetch --depth=1 origin ${job.baseSha} && git -C /workspace/repo checkout --detach ${job.baseSha} && git -C /workspace/repo rev-parse HEAD`,
		{ timeout: 60_000 },
	);
	expect(sandbox.writeFile).toHaveBeenCalledWith('/tmp/factory-ready', job.baseSha);
	expect(mount).toHaveBeenCalledWith({ id: 'test' });
});

it.each(['clone', 'checkout', 'wrong-sha'])(
	'refuses to mark ready or mount after %s failure',
	async (failure) => {
		if (failure === 'clone')
			sandbox.gitCheckout.mockResolvedValue({ success: false });
		else
			sandbox.exec.mockResolvedValue({
				stdout: 'b'.repeat(40),
				success: failure !== 'checkout',
			});
		await expect(
			createJobSandbox(job).createSandbox({ id: 'test' }),
		).rejects.toMatchObject({ _tag: 'SandboxError' });
		expect(sandbox.writeFile).not.toHaveBeenCalled();
		expect(mount).not.toHaveBeenCalled();
	},
);

it('reuses a ready sandbox without resetting reproduction work', async () => {
	sandbox.exists.mockResolvedValue({ exists: true });
	await createJobSandbox(job).createSandbox({ id: 'test' });
	expect(sandbox.gitCheckout).not.toHaveBeenCalled();
	expect(sandbox.exec).not.toHaveBeenCalled();
	expect(mount).toHaveBeenCalled();
});

it('retries commit checkout after an interrupted setup without cloning again', async () => {
	sandbox.exists
		.mockResolvedValueOnce({ exists: false })
		.mockResolvedValueOnce({ exists: true });
	await createJobSandbox(job).createSandbox({ id: 'test' });
	expect(sandbox.gitCheckout).not.toHaveBeenCalled();
	expect(sandbox.exec).toHaveBeenCalled();
	expect(sandbox.writeFile).toHaveBeenCalledWith('/tmp/factory-ready', job.baseSha);
});
