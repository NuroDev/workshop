import { execFile } from 'node:child_process';
import { glob } from 'node:fs/promises';
import { URL } from 'node:url';

import { JsonValidationError, safeJsonParse } from '@nurodev/workers-utils/json';
import type { JsonParseError } from '@nurodev/workers-utils/json';
import { Result, TaggedError } from 'better-result';
import type { ZodType } from 'zod';

import { QueueListSchema, SubscriptionListSchema } from '#/schemas/cf-cli.schema.ts';

const QUEUE_NAME = 'build-events';
const SOURCE_TYPE = 'workersBuilds.worker';

type ListError = CfError | JsonParseError | JsonValidationError;

/**
 * `cf` could not start, or exited with a failure.
 */
export class CfError extends TaggedError('CfError')<{
	cause: unknown;
	message: string;
}> {}

/**
 * The account has no `build-events` queue.
 */
export class QueueNotFoundError extends TaggedError('QueueNotFoundError')<{
	message: string;
}> {
	constructor() {
		super({
			message: `The queue ${QUEUE_NAME} does not exist. Create it first with \`cf queues create --queue-name ${QUEUE_NAME}\`.`,
		});
	}
}

/**
 * Runs `cf` with `args`, and returns the JSON that it prints.
 */
export type RunCf = (
	args: Array<string>,
) => Promise<Result<unknown, CfError | JsonParseError>>;

/**
 * What {@link subscribeWorkers} did for one Worker.
 */
export type SubscribeOutcome =
	| {
			error: CfError | JsonParseError;
			status: 'failed';
			worker: string;
	  }
	| {
			status: 'added';
			worker: string;
	  }
	| {
			status: 'unchanged';
			worker: string;
	  };

/**
 * Subscribes the `build-events` queue to the builds of each Worker that has no
 * subscription yet. It never changes an existing subscription.
 *
 * @param workers The names of the Workers
 * @param runCf Runs the `cf` CLI
 * @returns One outcome per Worker, or the error that stopped it before the first one
 */
export async function subscribeWorkers(
	workers: Array<string>,
	runCf: RunCf,
): Promise<Result<Array<SubscribeOutcome>, ListError | QueueNotFoundError>> {
	return Result.gen(async function* () {
		const queueId = yield* Result.await(findQueueId(runCf));
		const subscribed = yield* Result.await(listSubscribedWorkers(queueId, runCf));

		const outcomes = await Promise.all(
			workers.map(async (worker): Promise<SubscribeOutcome> =>
				subscribed.has(worker)
					? {
							status: 'unchanged',
							worker,
						}
					: addSubscription(worker, queueId, runCf),
			),
		);

		return Result.ok(outcomes);
	});
}

async function findQueueId(
	runCf: RunCf,
): Promise<Result<string, ListError | QueueNotFoundError>> {
	const queues = await list(
		['queues', 'list', '--name', QUEUE_NAME],
		QueueListSchema,
		runCf,
	);

	return queues.andThen(([queue]) =>
		queue ? Result.ok(queue.queue_id) : Result.err(new QueueNotFoundError()),
	);
}

async function listSubscribedWorkers(
	queueId: string,
	runCf: RunCf,
): Promise<Result<Set<string | undefined>, ListError>> {
	const subscriptions = await list(
		['queues', 'subscriptions', 'list', '--queue-id', queueId, '--per-page', '100'],
		SubscriptionListSchema,
		runCf,
	);

	return subscriptions.map(
		(items) =>
			new Set(
				items
					.filter(({ source }) => source.type === SOURCE_TYPE)
					.map(({ source }) => source.worker_name),
			),
	);
}

async function list<T>(
	args: Array<string>,
	schema: ZodType<T>,
	runCf: RunCf,
): Promise<Result<T, ListError>> {
	const output = await runCf(args);

	return output.andThen((value) => {
		const parsed = schema.safeParse(value);
		return parsed.success
			? Result.ok(parsed.data)
			: Result.err(
					new JsonValidationError({
						issues: parsed.error.issues,
						value,
					}),
				);
	});
}

async function addSubscription(
	worker: string,
	queueId: string,
	runCf: RunCf,
): Promise<SubscribeOutcome> {
	const created = await runCf([
		'queues',
		'subscriptions',
		'create',
		'--name',
		`builds-${worker}`,
		'--source-type',
		SOURCE_TYPE,
		'--source-worker-name',
		worker,
		'--destination-type',
		'queues.queue',
		'--destination-queue-id',
		queueId,
		'--events',
		'build.succeeded',
		'build.failed',
		'build.canceled',
		'--enabled',
	]);

	return created.match<SubscribeOutcome>({
		err: (error) => ({
			error,
			status: 'failed',
			worker,
		}),
		ok: () => ({
			status: 'added',
			worker,
		}),
	});
}

async function runCfCli(
	args: Array<string>,
): Promise<Result<unknown, CfError | JsonParseError>> {
	const output = await Result.tryPromise({
		catch: (cause) =>
			new CfError({
				cause,
				message: cause instanceof Error ? cause.message : String(cause),
			}),
		try: async () =>
			new Promise<string>((resolve, reject) => {
				execFile('cf', args, (error, stdout) => {
					if (error) {
						reject(error);
						return;
					}
					resolve(stdout);
				});
			}),
	});

	return output.andThen((stdout) => safeJsonParse(stdout));
}

function printError(message: string): void {
	process.stderr.write(`${message}\n`);
	process.exitCode = 1;
}

if (import.meta.main) {
	const configs = await Array.fromAsync(
		glob('*/cloudflare.config.ts', {
			cwd: new URL('../../', import.meta.url),
		}),
	);
	const workers = configs.map((path) => path.replace(/\/.*$/u, '')).toSorted();

	const result = await subscribeWorkers(workers, runCfCli);
	result.match({
		err: (error) => {
			printError(error.message);
		},
		ok: (outcomes) => {
			for (const outcome of outcomes) {
				process.stdout.write(`${outcome.worker}: ${outcome.status}\n`);
				if (outcome.status === 'failed') printError(outcome.error.message);
			}
		},
	});
}
