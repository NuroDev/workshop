import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vite-plus/test';

import { PAGE_MANIFESTS } from '#/tests/drift/selectors.ts';
import { assertSelectorsPresent, fetchPage, isOnline } from '#/tests/drift/utils.ts';

const SNAPSHOT_DIR = new URL('../fixtures/html/snapshots/', import.meta.url);

const enabled = process.env.SKIP_VLR_DRIFT !== 'true' && (await isOnline());

describe.skipIf(!enabled)('HTML drift detection', () => {
	for (const manifest of PAGE_MANIFESTS) {
		describe(manifest.name, () => {
			it('snapshot passes all selector checks (sanity)', () => {
				const html = readFileSync(
					new URL(manifest.snapshotFile, SNAPSHOT_DIR),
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
	return `Selector failures:\n${failures.map((f) => `  - "${f.selector}": ${f.reason}`).join('\n')}`;
}
