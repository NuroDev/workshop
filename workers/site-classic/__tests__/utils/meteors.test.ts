import { describe, it } from 'vite-plus/test';

import { WAVE_INTERVAL_MS, getWave } from '#/utils/meteors.ts';

const WAVE_START = WAVE_INTERVAL_MS * 223_000_000;

describe('getWave', () => {
	it('gives the same meteors throughout a wave', ({ expect }) => {
		const start = getWave(WAVE_START);
		const end = getWave(WAVE_START + WAVE_INTERVAL_MS - 1);

		expect(end.meteors).toEqual(start.meteors);
		expect(start.elapsedMs).toBe(0);
		expect(end.elapsedMs).toBe(WAVE_INTERVAL_MS - 1);
	});

	it('varies the meteors, and lands each before the next wave', ({ expect }) => {
		const waves = Array.from(
			{
				length: 1_000,
			},
			(_, index) => getWave(WAVE_START + index * WAVE_INTERVAL_MS).meteors,
		);
		const meteors = waves.flat();

		const counts = new Set(waves.map((wave) => wave.length));
		expect([...counts].toSorted((a, b) => a - b)).toEqual([
			8, 9, 10, 11, 12, 13, 14, 15,
		]);
		expect(new Set(meteors.map(({ leftRatio }) => leftRatio)).size).toBeGreaterThan(
			meteors.length * 0.99,
		);

		const mean =
			meteors.reduce((sum, { leftRatio }) => sum + leftRatio, 0) / meteors.length;
		expect(mean).toBeCloseTo(0.375, 1);
		for (const { delayMs, durationMs, leftRatio, topPx } of meteors) {
			expect(delayMs + durationMs).toBeLessThan(WAVE_INTERVAL_MS);
			expect(leftRatio).toBeGreaterThanOrEqual(-0.125);
			expect(leftRatio).toBeLessThan(0.875);
			expect(topPx).toBeLessThanOrEqual(0);
		}
	});
});
