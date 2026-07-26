/**
 * The worker-side test harness.
 *
 * This is the piece that runs *inside* workerd: it imports the test file
 * (which registers suites via `describe`/`test` at module scope), drives them
 * with `@vitest/runner`, and returns a flat result list.
 *
 * It deliberately builds on `@vitest/runner` rather than `vitest/worker`: the
 * latter's module graph performs disallowed operations (timers, random) in
 * global scope, which workerd rejects at startup. See `plans/decisions.md`.
 */

/** Result of a single test, flattened out of the runner's task tree. */
export interface HarnessTestResult {
	/** Failure message, when the test did not pass. */
	error?: string;
	/** Full name including enclosing suites, e.g. `math > adds up`. */
	name: string;
	state: string;
}

export interface HarnessRunResult {
	results: Array<HarnessTestResult>;
}

/**
 * Generates the harness entry module for a test file.
 *
 * It imports the test file **by path** rather than inlining its code, so the
 * harness and the test file end up in one bundle sharing a single
 * `@vitest/runner` instance. Two instances would mean the test registers into
 * one collector while the harness runs another, and nothing would execute.
 *
 * @param testFilePath - Absolute path to the test file.
 */
export function createHarnessSource(testFilePath: string): string {
	const specifier = JSON.stringify(testFilePath);
	return [
		"import { startTests } from '@vitest/runner';",
		'',
		'const runner = {',
		'\tconfig: {',
		'\t\thookTimeout: 10_000,',
		'\t\tmaxConcurrency: 1,',
		'\t\tretry: 0,',
		'\t\tsequence: {},',
		'\t\ttestTimeout: 10_000,',
		'\t},',
		`\timportFile: () => import(${specifier}),`,
		'};',
		'',
		'function flatten(tasks, prefix, out) {',
		'\tfor (const task of tasks) {',
		"\t\tconst name = prefix ? prefix + ' > ' + task.name : task.name;",
		"\t\tif (task.type === 'test') {",
		'\t\t\tout.push({',
		'\t\t\t\terror: task.result?.errors?.[0]?.message,',
		'\t\t\t\tname,',
		"\t\t\t\tstate: task.result?.state ?? 'skip',",
		'\t\t\t});',
		'\t\t} else if (Array.isArray(task.tasks)) {',
		'\t\t\tflatten(task.tasks, name, out);',
		'\t\t}',
		'\t}',
		'}',
		'',
		'export default {',
		'\tasync fetch() {',
		`\t\tconst files = await startTests([${specifier}], runner);`,
		'\t\tconst results = [];',
		"\t\tflatten(files[0]?.tasks ?? [], '', results);",
		'\t\treturn Response.json({ results });',
		'\t},',
		'};',
		'',
	].join('\n');
}
