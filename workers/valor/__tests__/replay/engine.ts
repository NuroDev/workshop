import type {
	WorkflowSleepDuration,
	WorkflowStep,
	WorkflowStepConfig,
} from 'cloudflare:workers';
import { expect, vi } from 'vite-plus/test';

const UNIT_MS: Record<string, number> = {
	day: 24 * 60 * 60 * 1000,
	hour: 60 * 60 * 1000,
	minute: 60 * 1000,
	second: 1000,
	week: 7 * 24 * 60 * 60 * 1000,
};

// Cloudflare's documented default for `step.do` without a config.
const DEFAULT_RETRIES = { backoff: 'exponential', delay: 10_000, limit: 5 } as const;

const EVICTION_DOWNTIME_MS = 1000;

// Wall time one step body takes, so a loop that never sleeps still moves the clock.
const STEP_LATENCY_MS = 1000;

// A tracked match takes well under this many durable steps; more means a loop
// that does not sleep.
const MAX_BOUNDARIES = 400;

/**
 * A replay rule the workflow broke. Thrown from the fake step so the run fails
 * at the offending step instead of drifting on.
 */
export class ReplayViolation extends Error {
	override name = 'ReplayViolation';
}

/** Raised inside `run()` to end one execution; the engine replays from the top. */
class Suspend extends Error {
	override name = 'Suspend';
}

type StepCallback = () => unknown;

type Settled = { error: Error } | { value: unknown };

/** Where the engine evicts the instance, counted over durable boundaries. */
export interface EngineFaults {
	evictAtBoundary: number | null;
}

/** What one instance did across every execution until it finished. */
export interface EngineRun<T> {
	boundaries: number;
	executions: number;
	outcome: { error: Error } | { output: T };
}

function toMs(duration: WorkflowSleepDuration | number): number {
	if (typeof duration === 'number') return duration;
	const [amount, unit] = duration.split(' ');
	const ms = UNIT_MS[(unit ?? '').replace(/s$/, '')];
	if (!ms) throw new ReplayViolation(`Unsupported duration "${duration}"`);
	return Number(amount) * ms;
}

function retryDelayMs(
	retries: NonNullable<WorkflowStepConfig['retries']>,
	attempt: number,
): number {
	if (typeof retries.delay === 'function')
		throw new ReplayViolation('Dynamic retry delays are not modelled');
	const base = toMs(retries.delay);
	if (retries.backoff === 'exponential') return base * 2 ** attempt;
	if (retries.backoff === 'linear') return base * (attempt + 1);
	return base;
}

function advanceClock(ms: number): void {
	vi.setSystemTime(Date.now() + ms);
}

// House rule, stricter than Cloudflare: the engine persists any
// structured-cloneable value, but valor keeps step results to plain JSON.
function persist(name: string, value: unknown): unknown {
	if (value === undefined) return undefined;
	// oxlint-disable-next-line unicorn/prefer-structured-clone -- The JSON round trip is the house rule this checks.
	const restored: unknown = JSON.parse(JSON.stringify(value));
	try {
		expect(restored).toEqual(value);
	} catch {
		throw new ReplayViolation(
			`Step "${name}" returned a value that does not survive persistence`,
		);
	}
	return restored;
}

/**
 * Runs a Workflow `run()` the way the Workflows engine does: every completed
 * step is persisted, every sleep and eviction ends the execution, and each new
 * execution replays `run()` from the top against the persisted results while
 * the fake clock moves on. Code that decides anything outside a step, or does
 * a side effect outside one, behaves differently on a replay.
 *
 * Sleeps always suspend here. The real engine may keep a short sleep in
 * memory, but it is allowed to evict at any boundary, so this is the stricter
 * schedule.
 */
export async function runWorkflow<T>(
	run: (step: WorkflowStep) => Promise<T>,
	{ evictAtBoundary }: EngineFaults,
): Promise<EngineRun<T>> {
	const journal = new Map<string, Settled>();
	const violations: Array<ReplayViolation> = [];
	// Step names in the order the instance first reached them.
	const history: Array<string> = [];
	let boundaries = 0;

	// Recorded as well as thrown, so a `catch` in `run()` cannot hide one.
	function violate(message: string): never {
		const violation = new ReplayViolation(message);
		violations.push(violation);
		throw violation;
	}

	for (let executions = 1; ; executions++) {
		const namesThisExecution = new Set<string>();
		let position = 0;
		// The real engine kills the isolate; here a `catch` in `run()` could swallow
		// the signal, so every later step call in this execution re-raises it.
		let suspended: Suspend | null = null;

		function suspend(reason: string): never {
			suspended = new Suspend(reason);
			throw suspended;
		}

		function claim(name: string): boolean {
			if (suspended) throw suspended;
			// House rule: Cloudflare numbers repeated names, but valor keeps them unique.
			if (namesThisExecution.has(name))
				violate(`Step name "${name}" is used twice in one execution`);
			namesThisExecution.add(name);
			const expected = history[position++];
			if (expected === undefined) history.push(name);
			else if (expected !== name)
				violate(
					`Replay diverged at step ${position}: reached "${name}" where an earlier execution reached "${expected}"`,
				);
			if (journal.has(name)) return false;
			boundaries++;
			if (boundaries > MAX_BOUNDARIES)
				violate(
					`Ran more than ${MAX_BOUNDARIES} durable steps without finishing`,
				);
			if (boundaries === evictAtBoundary) {
				advanceClock(EVICTION_DOWNTIME_MS);
				suspend(`evicted before "${name}"`);
			}
			return true;
		}

		async function runStep(
			name: string,
			configOrCallback: WorkflowStepConfig | StepCallback,
			maybeCallback?: StepCallback,
		): Promise<unknown> {
			const callback = maybeCallback ?? (configOrCallback as StepCallback);
			const config = maybeCallback ? (configOrCallback as WorkflowStepConfig) : {};
			if (claim(name)) {
				const retries = config.retries ?? DEFAULT_RETRIES;
				for (let attempt = 0; ; attempt++) {
					try {
						advanceClock(STEP_LATENCY_MS);
						journal.set(name, { value: persist(name, await callback()) });
						break;
					} catch (error) {
						if (error instanceof Error && error.name === 'ReplayViolation')
							violate(error.message);
						if (
							attempt >= retries.limit ||
							(error instanceof Error && error.name === 'NonRetryableError')
						) {
							journal.set(name, {
								error:
									error instanceof Error
										? error
										: new Error(String(error)),
							});
							break;
						}
						advanceClock(retryDelayMs(retries, attempt));
					}
				}
			}
			const settled = journal.get(name);
			if (!settled) throw new ReplayViolation(`Step "${name}" has no result`);
			if ('error' in settled) throw settled.error;
			return settled.value === undefined
				? undefined
				: structuredClone(settled.value);
		}

		function sleepUntil(name: string, wakeAt: number): Promise<void> {
			if (!claim(name)) return Promise.resolve();
			journal.set(name, { value: undefined });
			vi.setSystemTime(Math.max(Date.now(), wakeAt));
			return suspend(`sleeping in "${name}"`);
		}

		const step = {
			do: runStep,
			sleep: async (name: string, duration: WorkflowSleepDuration | number) =>
				sleepUntil(name, Date.now() + toMs(duration)),
			sleepUntil: async (name: string, timestamp: Date | number) =>
				sleepUntil(name, new Date(timestamp).getTime()),
		} as unknown as WorkflowStep;

		let outcome: EngineRun<T>['outcome'];
		try {
			outcome = { output: await run(step) };
		} catch (error) {
			outcome = {
				error: error instanceof Error ? error : new Error(String(error)),
			};
		}
		if (!suspended && position < history.length)
			violations.push(
				new ReplayViolation(
					`Replay finished before reaching "${history[position]}", which an earlier execution ran`,
				),
			);
		const [violation] = violations;
		if (violation) return { boundaries, executions, outcome: { error: violation } };
		if (suspended) continue;
		return { boundaries, executions, outcome };
	}
}
