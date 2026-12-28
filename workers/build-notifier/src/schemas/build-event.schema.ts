import { env } from 'cloudflare:workers';
import { z } from 'zod';

const CANCELLED_OUTCOMES = new Set<string | null>(['canceled', 'cancelled']);

const STATUS_BY_TYPE = {
	'cf.workersBuilds.worker.build.canceled': 'cancelled',
	'cf.workersBuilds.worker.build.failed': 'failed',
	'cf.workersBuilds.worker.build.succeeded': 'succeeded',
} as const;

const TimeSchema = z.iso.datetime().nullish();

export const BuildEventSchema = z
	.object({
		metadata: z.object({
			accountId: z.string(),
		}),
		payload: z.object({
			// The Builds API reports outcomes that the event docs do not list, such as `fail`.
			buildOutcome: z.string().nullable(),
			buildTriggerMetadata: z.object({
				branch: z.string(),
				commitHash: z.string(),
				commitMessage: z.string(),
				providerAccountName: z.string(),
				repoName: z.string(),
			}),
			buildUuid: z.string(),
			runningAt: TimeSchema,
			stoppedAt: TimeSchema,
		}),
		source: z.object({
			workerName: z.string(),
		}),
		type: z.enum([
			'cf.workersBuilds.worker.build.canceled',
			'cf.workersBuilds.worker.build.failed',
			'cf.workersBuilds.worker.build.succeeded',
		]),
	})
	.transform(({ metadata, payload, source, type }) => {
		const { buildOutcome, buildTriggerMetadata, ...build } = payload;

		return {
			...build,
			...buildTriggerMetadata,
			accountId: metadata.accountId,
			status: CANCELLED_OUTCOMES.has(buildOutcome)
				? ('cancelled' as const)
				: STATUS_BY_TYPE[type],
			target:
				buildTriggerMetadata.branch === env.PRODUCTION_BRANCH
					? ('production' as const)
					: ('preview' as const),
			workerName: source.workerName,
		};
	});

export type BuildEvent = z.infer<typeof BuildEventSchema>;
