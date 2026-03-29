import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PAGE_MANIFESTS } from './selectors';
import { assertSelectorsPresent, fetchPage, isOnline } from './utils';

const SNAPSHOT_DIR = resolve(__dirname, '../fixtures/html/snapshots');

const online = await isOnline();

describe.skipIf(!online)('HTML drift detection', () => {
	for (const manifest of PAGE_MANIFESTS) {
		describe(manifest.name, () => {
			it('snapshot passes all selector checks (sanity)', () => {
				const html = readFileSync(
					resolve(SNAPSHOT_DIR, manifest.snapshotFile),
					'utf-8',
				);

				const failures = assertSelectorsPresent(html, manifest.selectors);

				expect(failures, formatFailures(failures)).toHaveLength(0);
			});

			it('live page passes all selector checks', async () => {
				const result = await fetchPage(manifest.urlPath);
				expect(result.isOk(), result.isErr() ? result.error.message : '').toBe(
					true,
				);

				const html = result.unwrap();
				const failures = assertSelectorsPresent(html, manifest.selectors);

				expect(failures, formatFailures(failures)).toHaveLength(0);
			}, 15_000);
		});
	}
});

function formatFailures(failures: Array<{ selector: string; reason: string }>): string {
	if (failures.length === 0) return '';
	return (
		'Selector failures:\n' +
		failures.map((f) => `  - "${f.selector}": ${f.reason}`).join('\n')
	);
}
