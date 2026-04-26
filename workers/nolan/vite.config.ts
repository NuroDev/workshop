import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BYTES_SUFFIX = '?bytes';

/**
 * Resolves `*?bytes` imports to an ESM module that exports the file's
 * contents as an `ArrayBuffer`. Bytes are inlined into the bundle as a
 * base64 string and decoded once at module init.
 *
 * Resolution bypasses other plugins via `import.meta.resolve` so that
 * specialized loaders (e.g. `@cloudflare/vite-plugin`'s wasm handler)
 * don't claim the underlying file before we read it.
 */
function bytesPlugin(): Plugin {
	return {
		enforce: 'pre',
		async load(id) {
			if (!id.endsWith(BYTES_SUFFIX)) return null;
			const filePath = id.slice(0, -BYTES_SUFFIX.length);
			const buffer = await readFile(filePath);
			const base64 = buffer.toString('base64');
			return [
				`const base64 = '${base64}';`,
				`const binary = atob(base64);`,
				`const bytes = new Uint8Array(binary.length);`,
				`for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);`,
				`export default bytes.buffer;`,
			].join('\n');
		},
		name: 'wasm-bytes',
		async resolveId(source, importer) {
			if (!source.endsWith(BYTES_SUFFIX)) return null;
			const bare = source.slice(0, -BYTES_SUFFIX.length);
			const parent = importer ? `file://${importer}` : import.meta.url;
			const resolvedUrl = import.meta.resolve(bare, parent);
			const filePath = fileURLToPath(resolvedUrl);
			return `${filePath}${BYTES_SUFFIX}`;
		},
	};
}

export default defineConfig({
	plugins: [bytesPlugin(), cloudflare()],
	resolve: {
		alias: {
			'~': path.resolve(__dirname, './src'),
		},
	},
});
