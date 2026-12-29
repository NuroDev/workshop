import type { QueueBody } from '@nurodev/workers-utils/queues';
import {
	createExecutionContext,
	createMessageBatch,
	getQueueResult,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import type { z } from 'zod';

import worker from '#/index.ts';
import type { BuildEventSchema } from '#/schemas/build-event.schema.ts';

interface EventOptions {
	branch?: string;
	commitMessage?: string;
	outcome?: string;
	runningAt?: string | null;
	type?: 'canceled' | 'failed' | 'succeeded';
	workerName?: string;
}

/**
 * Builds an event the way Workers Builds sends it. It is a success on `main` by default.
 */
export function buildEvent(options: EventOptions = {}): z.input<typeof BuildEventSchema> {
	const {
		branch = 'main',
		commitMessage = 'Fix bug in authentication',
		outcome = 'success',
		runningAt = '2025-05-01T02:48:59.132Z',
		type = 'succeeded',
		workerName = 'my-worker',
	} = options;

	const event = {
		metadata: {
			accountId: 'f9f79265f388666de8122cfb508d7776',
			eventSchemaVersion: 1,
			eventSubscriptionId: '1830c4bb612e43c3af7f4cada31fbf3f',
			eventTimestamp: '2025-05-01T02:48:57.132Z',
		},
		payload: {
			buildOutcome: outcome,
			buildTriggerMetadata: {
				author: 'developer@example.com',
				branch,
				buildCommand: 'npm run build',
				buildTriggerSource: 'push_event',
				commitHash: 'abc123def456',
				commitMessage,
				deployCommand: 'wrangler deploy',
				providerAccountName: 'github-user',
				providerType: 'github',
				repoName: 'my-worker-repo',
				rootDirectory: '/',
			},
			buildUuid: 'build-1',
			createdAt: '2025-05-01T02:48:57.132Z',
			initializingAt: '2025-05-01T02:48:58.132Z',
			runningAt,
			status: 'stopped',
			stoppedAt: '2025-05-01T02:50:15.132Z',
		},
		source: {
			type: 'workersBuilds.worker',
			workerName,
		},
		type: `cf.workersBuilds.worker.build.${type}` as const,
	};

	return event;
}

/**
 * Delivers one batch to the Worker, and lists the ids of the messages that it acked and
 * retried. The ids count up from `1`.
 */
export async function deliver(
	...bodies: Array<QueueBody>
): Promise<{ acked: Array<string>; retried: Array<string> }> {
	const batch = createMessageBatch(
		'build-events',
		bodies.map((body, index) => ({
			attempts: 1,
			body,
			id: String(index + 1),
			timestamp: new Date(),
		})),
	);
	const ctx = createExecutionContext();

	await worker.queue(batch, env, ctx);
	const { explicitAcks, retryMessages } = await getQueueResult(batch, ctx);

	return {
		acked: explicitAcks.toSorted(),
		retried: retryMessages.map(({ msgId }) => msgId),
	};
}
