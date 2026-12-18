import { glob, readFile } from 'node:fs/promises';

import { defineConfig } from 'bumpp';

const manifests = glob('{packages,workers}/**/package.json', {
	exclude: ['**/node_modules/**'],
});
const files: Array<string> = [];
for await (const path of manifests) {
	const manifest: unknown = JSON.parse(await readFile(path, 'utf8'));
	const isPrivate =
		typeof manifest === 'object' &&
		manifest !== null &&
		'private' in manifest &&
		manifest.private === true;
	if (isPrivate) continue;

	files.push(path);
}

export default defineConfig({
	commit: 'chore(workspace): release v%s',
	files,
});
