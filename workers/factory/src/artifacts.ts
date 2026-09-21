import { Buffer } from 'node:buffer';

import { streamFile } from '@cloudflare/sandbox';
import { Result } from 'better-result';
import { env } from 'cloudflare:workers';
import * as v from 'valibot';

import type { Job, ReproductionArtifact } from './contracts';
import { ReproductionUploadError, InvalidArchiveError } from './errors';
import { getJobSandbox } from './sandbox';
import { FactoryOriginSchema } from './schemas/artifacts';

const MAX_ARCHIVE_BYTES = 10 * 1024 * 1024;

/** Retain only the explicit reproduction archive, never the entire sandbox. */
export async function uploadReproduction(
	job: Job,
	scheduleDeletion: (artifact: ReproductionArtifact) => Promise<void>,
): Promise<Result<ReproductionArtifact, ReproductionUploadError>> {
	return Result.tryPromise({
		catch: (cause) => new ReproductionUploadError(cause),
		try: async () => {
			const origin = v.parse(FactoryOriginSchema, job.origin);
			const token = crypto.randomUUID().replaceAll('-', '');

			const artifact = {
				expiresAt:
					Date.now() +
					job.config.issues.reproduction.upload.retentionDays * 86_400_000,
				key: `reproductions/${token}`,
				url: new URL(`/reproductions/${token}`, origin).href,
			};

			// Persist cleanup before uploading so an interrupted result cannot orphan an object.
			await scheduleDeletion(artifact);
			const sandbox = await getJobSandbox(job);
			const stream = await sandbox.readFileStream('/workspace/reproduction.tar.gz');

			const chunks: Array<Uint8Array> = [];
			let size = 0;
			for await (const chunk of streamFile(stream)) {
				if (typeof chunk === 'string') {
					throw new InvalidArchiveError({
						message: 'Expected a binary archive.',
					});
				}

				size += chunk.byteLength;
				if (size > MAX_ARCHIVE_BYTES) {
					throw new InvalidArchiveError({
						message: 'Reproduction archive exceeds 10 MiB.',
					});
				}

				chunks.push(chunk);
			}

			const archive = Buffer.concat(chunks);
			if (archive[0] !== 0x1f || archive[1] !== 0x8b) {
				throw new InvalidArchiveError({
					message: 'Expected a gzip archive.',
				});
			}

			await env.REPRODUCTIONS.put(artifact.key, archive, {
				customMetadata: {
					expiresAt: String(artifact.expiresAt),
					issueNumber: String(job.number),
				},
				httpMetadata: {
					contentType: 'application/gzip',
				},
			});

			return artifact;
		},
	});
}
