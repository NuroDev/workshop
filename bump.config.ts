import { glob } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

import { defineConfig } from 'bumpp';

const manifests = glob('{packages,workers}/**/package.json', {
	exclude: ['**/node_modules/**'],
});
const files: Array<string> = [];
for await (const path of manifests) {
	const pathUrl = pathToFileURL(path);
	const json: unknown = await import(pathUrl.href, {
		with: {
			type: 'json',
		},
	});
	const manifest =
		typeof json === 'object' && json !== null && 'default' in json
			? json.default
			: undefined;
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
