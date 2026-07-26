import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Specifier the harness imports; aliased to the real test file at bundle time. */
export const TEST_FILE_SPECIFIER = 'nanoflare-test-file';

// The harness ships as source because it is bundled per run (each run aliases
// a different test file), so it must be locatable from both the built package
// and this package's own tests, which import `src` directly.
const CANDIDATES = ['./workers/harness.worker.ts', '../src/workers/harness.worker.ts'];

/** Absolute path to the harness worker source. */
export function resolveHarnessPath(): string {
	for (const candidate of CANDIDATES) {
		const path = fileURLToPath(new URL(candidate, import.meta.url));
		if (existsSync(path)) return path;
	}
	throw new Error('Could not locate the nanoflare test harness worker source.');
}
