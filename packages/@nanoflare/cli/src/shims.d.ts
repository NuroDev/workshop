/**
 * Modules imported with the `?worker-source` suffix are replaced at build
 * time by `@nanoflare/bundle`'s plugin with the bundled source string.
 */
declare module '*?worker-source' {
	const source: string;
	export default source;
}
