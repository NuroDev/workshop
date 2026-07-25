import { Result } from 'better-result';
import { describe, expect, it } from 'vitest';
import { ConfigError, parseConfig } from '~/parse';
import { NanoflareConfigSchema } from '~/schema';

describe('NanoflareConfigSchema', () => {
	it('applies defaults when only an entry is provided', () => {
		const config = NanoflareConfigSchema.parse({ entry: 'src/index.ts' });

		expect(config).toStrictEqual({
			compatibilityFlags: [],
			entry: 'src/index.ts',
			host: 'localhost',
			name: 'worker',
			port: 8787,
		});
	});

	it('accepts a fully specified config', () => {
		const config = NanoflareConfigSchema.parse({
			compatibilityDate: '2026-07-21',
			compatibilityFlags: ['nodejs_compat'],
			entry: 'worker.ts',
			host: '127.0.0.1',
			name: 'my-worker',
			port: 0,
		});

		expect(config.compatibilityDate).toBe('2026-07-21');
		expect(config.port).toBe(0);
	});

	it('rejects a missing entry', () => {
		expect(NanoflareConfigSchema.safeParse({}).success).toBe(false);
	});

	it('rejects an invalid compatibility date', () => {
		const parsed = NanoflareConfigSchema.safeParse({
			compatibilityDate: 'yesterday',
			entry: 'src/index.ts',
		});

		expect(parsed.success).toBe(false);
	});

	it('rejects invalid worker names', () => {
		for (const name of ['My-Worker', '-worker', 'worker name', '']) {
			const parsed = NanoflareConfigSchema.safeParse({ entry: 'a.ts', name });
			expect(parsed.success).toBe(false);
		}
	});

	it('rejects out-of-range ports', () => {
		for (const port of [-1, 65_536, 1.5]) {
			const parsed = NanoflareConfigSchema.safeParse({ entry: 'a.ts', port });
			expect(parsed.success).toBe(false);
		}
	});
});

describe('parseConfig', () => {
	it('returns Ok with defaults applied', () => {
		const result = parseConfig({ entry: 'src/index.ts' });

		expect(Result.isOk(result)).toBe(true);
		if (Result.isOk(result)) {
			expect(result.value.port).toBe(8787);
		}
	});

	it('returns a ConfigError with readable issues for invalid input', () => {
		const result = parseConfig({ port: 'not-a-port' });

		expect(Result.isError(result)).toBe(true);
		if (Result.isError(result)) {
			expect(result.error).toBeInstanceOf(ConfigError);
			expect(result.error.message).toContain('entry');
			expect(result.error.issues.length).toBeGreaterThan(0);
		}
	});
});
