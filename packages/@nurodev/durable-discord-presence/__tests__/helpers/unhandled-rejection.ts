import { onTestFinished } from 'vite-plus/test';
import { z } from 'zod';

type RejectionListener = (reason: unknown) => void;

// `@cloudflare/workers-types` declares `process` as `any`.
const RejectionEmitterSchema = z.custom<{
	off: (event: 'unhandledRejection', listener: RejectionListener) => void;
	on: (event: 'unhandledRejection', listener: RejectionListener) => void;
}>(
	(value) =>
		typeof value === 'object' && value !== null && 'off' in value && 'on' in value,
);

/**
 * Resolves with the reason of the next unhandled rejection, and keeps that one rejection
 * from failing the run. Vitest reports no unhandled rejection while another listener is
 * attached, so the listener detaches on the first rejection, or when the test ends.
 */
export async function takeUnhandledRejection(): Promise<string> {
	const emitter = RejectionEmitterSchema.parse(process);
	const { promise, resolve } = Promise.withResolvers<string>();
	const listener = (reason: unknown): void => {
		emitter.off('unhandledRejection', listener);
		resolve(String(reason));
	};
	emitter.on('unhandledRejection', listener);
	onTestFinished(() => {
		emitter.off('unhandledRejection', listener);
	});

	return promise;
}
