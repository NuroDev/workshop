/**
 * The user's test file, injected at bundle time by aliasing this specifier
 * to the real path (see `@nanoflare/bundle`'s `alias` option).
 */
declare module 'nanoflare-test-file' {
	const testModule: unknown;
	export default testModule;
}
