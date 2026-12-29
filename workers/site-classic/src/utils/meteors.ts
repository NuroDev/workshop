export const WAVE_INTERVAL_MS = 8_000;

export interface Meteor {
	delayMs: number;
	durationMs: number;
	leftRatio: number;
	topPx: number;
}

/**
 * Gets the meteors in the sky at a moment. The number of the wave seeds them, so every
 * browser shows the same ones without a server.
 *
 * @param now The time in milliseconds since the Unix epoch
 */
export function getWave(now: number): { elapsedMs: number; meteors: Array<Meteor> } {
	const random = createMulberry32(Math.floor(now / WAVE_INTERVAL_MS));
	const count = Math.floor(random() * 8) + 8;

	return {
		elapsedMs: now % WAVE_INTERVAL_MS,
		meteors: Array.from(
			{
				length: count,
			},
			() => ({
				delayMs: random() * 600 + 200,
				durationMs: random() * 5_000 + 1_000,
				leftRatio: random() - 0.125,
				topPx: -Math.floor(random() * 400),
			}),
		),
	};
}

function createMulberry32(seed: number): () => number {
	let state = seed;

	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let mixed = Math.imul(state ^ (state >>> 15), state | 1);
		mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
	};
}
