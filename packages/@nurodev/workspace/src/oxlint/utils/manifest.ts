import { existsSync, readFileSync } from 'node:fs';

/**
 * The fields of a `package.json` that the rules read.
 */
interface Manifest {
	bin?: Record<string, string> | string;
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
	exports?: Record<string, unknown>;
	files?: Array<string>;
	imports?: Record<string, unknown>;
	name?: string;
	optionalDependencies?: Record<string, string>;
	peerDependencies?: Record<string, string>;
	private?: boolean;
	publishConfig?: { exports?: Record<string, unknown> };
	scripts?: Record<string, string>;
}

function isManifest(value: unknown): value is Manifest {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Finds the `package.json` that owns a directory.
 *
 * @param directory File URL of the directory, with a trailing slash
 * @returns File URL of the nearest `package.json`, or `undefined` when there is none
 */
export function findManifest(directory: URL): URL | undefined {
	const manifest = new URL('package.json', directory);
	if (existsSync(manifest)) {
		return manifest;
	}

	const parent = new URL('..', directory);
	return parent.href === directory.href ? undefined : findManifest(parent);
}

/**
 * Reads a `package.json`.
 *
 * @param file File URL of the manifest
 * @returns The manifest, empty when the file does not hold an object
 */
export function readManifest(file: URL): Manifest {
	// oxlint-disable-next-line nurodev/schema/no-throwing-parse -- A lint plugin stays free of runtime dependencies such as `better-result`.
	const manifest: unknown = JSON.parse(readFileSync(file, 'utf8'));
	return isManifest(manifest) ? manifest : {};
}
