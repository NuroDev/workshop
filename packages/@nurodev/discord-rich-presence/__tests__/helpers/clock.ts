import { runDurableObjectAlarm } from 'cloudflare:test';
import { afterEach, beforeEach, vi } from 'vite-plus/test';

/**
 * How long the gateway waits after a close code that a retry cannot fix.
 */
export const ONE_HOUR_MS = 3_600_000;

/**
 * Fakes `Date`, and only `Date`, during each test of the file that calls it. Timers stay
 * real, and a test moves the clock with `vi.advanceTimersByTime` or {@link elapse}.
 */
export function fakeDateInEachTest(): void {
	beforeEach(() => {
		vi.useFakeTimers({
			toFake: ['Date'],
		});
	});

	afterEach(() => {
		vi.useRealTimers();
	});
}

/**
 * Moves the clock forward and runs the object's alarm, as the runtime would once the time
 * passed.
 */
export async function elapse(stub: DurableObjectStub, ms: number): Promise<void> {
	vi.advanceTimersByTime(ms);
	await runDurableObjectAlarm(stub);
}
