import { describe, expect, it } from 'vitest';
import {
	BundleError,
	ConfigError,
	defaultCompatibilityDate,
	EntryNotFoundError,
	generateWorkerdConfig,
	NanoflareConfigSchema,
	parseConfig,
	resolveEntry,
	resolveWorkerd,
	startDevServer,
	WorkerdAddressInUseError,
	WorkerdResolveError,
	WorkerdRuntime,
	WorkerdSpawnError,
	WorkerdStartupError,
} from '~/index';

// A deliberate second copy of the public surface: a re-export dropped from
// src/index.ts fails the typecheck (missing named import) and this test.
const PUBLIC_EXPORTS = {
	BundleError,
	ConfigError,
	EntryNotFoundError,
	WorkerdAddressInUseError,
	WorkerdResolveError,
	WorkerdRuntime,
	WorkerdSpawnError,
	WorkerdStartupError,
	defaultCompatibilityDate,
	generateWorkerdConfig,
	parseConfig,
	resolveEntry,
	resolveWorkerd,
	startDevServer,
};

describe('nanoflare export surface', () => {
	it('re-exports the public functions and classes', () => {
		for (const [name, value] of Object.entries(PUBLIC_EXPORTS)) {
			expect(value, name).toBeTypeOf('function');
		}
	});

	it('re-exports a working config schema', () => {
		const parsed = NanoflareConfigSchema.parse({ entry: 'src/index.ts' });
		expect(parsed.port).toBe(8787);
	});
});
