import { Result } from 'better-result';
import { describe, it } from 'vite-plus/test';

import { CfError, subscribeWorkers } from '#/scripts/subscribe.ts';
import type { RunCf } from '#/scripts/subscribe.ts';

const QUEUE = {
	queue_id: 'queue-1',
	queue_name: 'build-events',
};

const CF_ERROR = new CfError({
	cause: null,
	message: 'Authentication error',
});

interface Account {
	failingWorkers?: Array<string>;
	queues?: unknown;
	subscriptions?: unknown;
}

interface Subscription {
	enabled: boolean;
	name: string;
	source: Record<'type' | 'worker_name', string>;
}

function buildSubscription(workerName: string): Subscription {
	return {
		enabled: true,
		name: `builds-${workerName}`,
		source: {
			type: 'workersBuilds.worker',
			worker_name: workerName,
		},
	};
}

/**
 * Stands in for `cf` signed in to an account. A created subscription shows up in the next
 * list, as it does on Cloudflare.
 */
function fakeCf({
	failingWorkers = [],
	queues = [QUEUE],
	subscriptions = [],
}: Account = {}): { creates: Array<Array<string>>; runCf: RunCf } {
	const added: Array<unknown> = [];
	const creates: Array<Array<string>> = [];

	return {
		creates,
		runCf: async (args) => {
			const command = args.join(' ');
			if (command === 'queues list --name build-events') return Result.ok(queues);

			if (
				command === 'queues subscriptions list --queue-id queue-1 --per-page 100'
			) {
				return Result.ok(
					Array.isArray(subscriptions)
						? [...subscriptions, ...added]
						: subscriptions,
				);
			}

			creates.push(args);
			const worker = args[args.indexOf('--source-worker-name') + 1] ?? '';
			if (failingWorkers.includes(worker)) {
				return Result.err(CF_ERROR);
			}

			const subscription = buildSubscription(worker);
			added.push(subscription);
			return Result.ok(subscription);
		},
	};
}

describe('subscribeWorkers', () => {
	it('subscribes only the Workers that have no subscription', async ({ expect }) => {
		const { creates, runCf } = fakeCf({
			subscriptions: [buildSubscription('pds')],
		});

		const result = await subscribeWorkers(['pds', 'site'], runCf);

		expect(result).toEqual(
			Result.ok([
				{
					status: 'unchanged',
					worker: 'pds',
				},
				{
					status: 'added',
					worker: 'site',
				},
			]),
		);
		expect(creates).toEqual([
			[
				'queues',
				'subscriptions',
				'create',
				'--name',
				'builds-site',
				'--source-type',
				'workersBuilds.worker',
				'--source-worker-name',
				'site',
				'--destination-type',
				'queues.queue',
				'--destination-queue-id',
				'queue-1',
				'--events',
				'build.succeeded',
				'build.failed',
				'build.canceled',
				'--enabled',
			],
		]);
	});

	it('creates nothing on a second run', async ({ expect }) => {
		const { creates, runCf } = fakeCf();

		await subscribeWorkers(['pds', 'site'], runCf);
		expect(creates).toHaveLength(2);

		const result = await subscribeWorkers(['pds', 'site'], runCf);

		expect(result).toEqual(
			Result.ok([
				{
					status: 'unchanged',
					worker: 'pds',
				},
				{
					status: 'unchanged',
					worker: 'site',
				},
			]),
		);
		expect(creates).toHaveLength(2);
	});

	it('leaves a disabled subscription with another name and other events alone', async ({
		expect,
	}) => {
		const { creates, runCf } = fakeCf({
			subscriptions: [
				{
					...buildSubscription('site'),
					enabled: false,
					events: ['build.failed'],
					name: 'made-by-hand',
				},
			],
		});

		const result = await subscribeWorkers(['site'], runCf);

		expect(result).toEqual(
			Result.ok([
				{
					status: 'unchanged',
					worker: 'site',
				},
			]),
		);
		expect(creates).toEqual([]);
	});

	it('does not count a subscription from another type of source', async ({
		expect,
	}) => {
		const { runCf } = fakeCf({
			subscriptions: [
				{
					name: 'builds-site',
					source: {
						type: 'workers.script',
						worker_name: 'site',
					},
				},
				{
					name: 'bucket-events',
					source: {
						type: 'r2',
					},
				},
			],
		});

		const result = await subscribeWorkers(['site'], runCf);

		expect(result).toEqual(
			Result.ok([
				{
					status: 'added',
					worker: 'site',
				},
			]),
		);
	});

	it('subscribes the other Workers when one fails', async ({ expect }) => {
		const { runCf } = fakeCf({
			failingWorkers: ['pds'],
		});

		const result = await subscribeWorkers(['pds', 'site'], runCf);

		expect(result).toMatchObject({
			status: 'ok',
			value: [
				{
					error: {
						_tag: 'CfError',
					},
					status: 'failed',
					worker: 'pds',
				},
				{
					status: 'added',
					worker: 'site',
				},
			],
		});
	});

	it.for([
		{
			account: {
				queues: [],
			},
			name: 'a missing queue',
			tag: 'QueueNotFoundError',
		},
		{
			account: {
				queues: [{}],
			},
			name: 'a malformed list of queues',
			tag: 'JsonValidationError',
		},
		{
			account: {
				subscriptions: {
					message: 'not a list',
				},
			},
			name: 'a malformed list of subscriptions',
			tag: 'JsonValidationError',
		},
	])('creates nothing on $name', async ({ account, tag }, { expect }) => {
		const { creates, runCf } = fakeCf(account);

		const result = await subscribeWorkers(['site'], runCf);

		expect(result).toMatchObject({
			error: {
				_tag: tag,
			},
			status: 'error',
		});
		expect(creates).toEqual([]);
	});

	it.for([
		{
			failing: 'queues list',
		},
		{
			failing: 'queues subscriptions list',
		},
	])('creates nothing when `cf $failing` fails', async ({ failing }, { expect }) => {
		const { creates, runCf } = fakeCf();

		const result = await subscribeWorkers(['site'], async (args) =>
			args.join(' ').startsWith(failing) ? Result.err(CF_ERROR) : runCf(args),
		);

		expect(result).toMatchObject({
			error: {
				_tag: 'CfError',
			},
			status: 'error',
		});
		expect(creates).toEqual([]);
	});
});
