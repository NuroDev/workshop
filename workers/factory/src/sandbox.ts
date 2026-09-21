import { Buffer } from 'node:buffer';

import { getSandbox } from '@cloudflare/sandbox';
import type { SandboxFactory } from '@flue/runtime';
import { cloudflareSandbox } from '@flue/runtime/cloudflare';
import { env } from 'cloudflare:workers';
import * as v from 'valibot';

import { getObjectName, type Job } from './contracts';
import { SandboxError } from './errors';
import { ShaSchema } from './schemas/github';

/** Short stable IDs stay within Cloudflare container naming limits. */
export async function digest(value: string): Promise<string> {
	const digestBuffer = await crypto.subtle.digest(
		'SHA-256',
		new TextEncoder().encode(value),
	);
	return Buffer.from(digestBuffer).toString('hex');
}

/** Separate containers for each attempt prevent cross-issue filesystem reuse. */
export async function getJobSandbox(job: Job): Promise<ReturnType<typeof getSandbox>> {
	const id = await digest(`${job.repositoryId}:${job.number}:${job.delivery}`);
	return getSandbox(env.SANDBOX, `factory-${id.slice(0, 40)}`);
}

/** Clone public source without credentials and pin the approved base commit. */
export function createJobSandbox(job: Job): SandboxFactory {
	return {
		createSandbox: async (options) => {
			await env.FLUE_FACTORY_AGENT.getByName(getObjectName(job)).getJob(
				job.delivery,
			);

			const sandbox = await getJobSandbox(job);
			const { exists: tmpDirExists } = await sandbox.exists('/tmp/factory-ready');
			if (!tmpDirExists) {
				const { sha } = v.parse(ShaSchema, { sha: job.baseSha });
				const { exists: cloned } = await sandbox.exists('/workspace/repo/.git');
				if (!cloned) {
					const clone = await sandbox.gitCheckout(
						`https://github.com/${encodeURIComponent(job.owner)}/${encodeURIComponent(job.repo)}.git`,
						{
							cloneTimeoutMs: 60_000,
							depth: 1,
							targetDir: '/workspace/repo',
						},
					);
					if (!clone.success) {
						throw new SandboxError({
							message: 'Public repository clone failed.',
						});
					}
				}

				// Fetch the approved SHA explicitly: the default branch may have advanced since admission.
				const checkout = await sandbox.exec(
					`git -C /workspace/repo fetch --depth=1 origin ${sha} && git -C /workspace/repo checkout --detach ${sha} && git -C /workspace/repo rev-parse HEAD`,
					{ timeout: 60_000 },
				);
				if (!checkout.success || checkout.stdout.trim() !== sha) {
					throw new SandboxError({
						message: 'Approved repository commit checkout failed.',
					});
				}

				await sandbox.writeFile('/tmp/factory-ready', job.baseSha);
			}

			return cloudflareSandbox(sandbox).createSandbox(options);
		},
	};
}

/** Destroy execution state after completion or a timed-out attempt. */
export async function destroyJobSandbox(job: Job): Promise<void> {
	if (!['reproduce', 'preview'].includes(job.action)) return;

	const sandbox = await getJobSandbox(job);
	await sandbox.destroy();
}
