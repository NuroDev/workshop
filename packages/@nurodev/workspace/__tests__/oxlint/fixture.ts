import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { afterAll } from 'vite-plus/test';

/**
 * Writes files to a temporary directory, and removes them after the tests of the file.
 *
 * @param files The text of each file by its path
 * @returns Resolves a path in the directory to an absolute path
 */
export function createFixture(files: Record<string, string>): (path: string) => string {
	const root = pathToFileURL(`${mkdtempSync(`${tmpdir()}/oxlint-plugin-`)}/`);
	for (const [path, text] of Object.entries(files)) {
		const file = new URL(path, root);
		mkdirSync(new URL('.', file), { recursive: true });
		writeFileSync(file, text);
	}

	afterAll(() => {
		rmSync(root, { force: true, recursive: true });
	});

	return (path) => fileURLToPath(new URL(path, root));
}
