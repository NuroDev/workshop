/**
 * Creates a deterministic pseudo-random number generator (mulberry32). The
 * only randomness source allowed anywhere in `src/game/`.
 *
 * @param seed - Integer seed; the same seed always produces the same sequence.
 *
 * @returns A function returning floats in `[0, 1)`.
 */
export function createRng(seed: number): () => number {
	let state = seed >>> 0;

	return function next(): number {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
