/**
 * The worker-side test harness — **real worker code**, not a generated
 * string. It runs inside workerd, drives the user's test file with
 * `@vitest/runner`, and returns a flat result list.
 *
 * The test file arrives through the `nanoflare-test-file` specifier, which
 * `@nanoflare/bundle`'s `alias` option redirects to the real path when the
 * harness is bundled. That keeps this file statically analysable and lets
 * harness and test share a single `@vitest/runner` instance.
 */

import { startTests, type Task, type VitestRunner } from '@vitest/runner';

/**
 * Placeholder id for the spec; the Node side knows the real path.
 *
 * The `import()` below must use this as a **literal**, not this constant: a
 * dynamic import of a variable cannot be statically resolved, so the test
 * file would not be bundled and nothing would run.
 */
const TEST_FILE_ID = 'nanoflare-test-file';

const TIMEOUT_MS = 10_000;

interface HarnessTaskResult {
	error?: string;
	name: string;
	state: string;
}

/**
 * `VitestRunnerConfig` is fully specified rather than cast: every field is
 * required by the type, and writing them out documents exactly which runner
 * behaviour the harness opts into.
 */
const runner: VitestRunner = {
	config: {
		allowOnly: true,
		chaiConfig: {},
		hookTimeout: TIMEOUT_MS,
		includeTaskLocation: false,
		maxConcurrency: 1,
		name: 'nanoflare',
		passWithNoTests: true,
		retry: 0,
		root: '/',
		sequence: { hooks: 'stack', seed: 0, setupFiles: 'list' },
		setupFiles: [],
		strictTags: false,
		tags: [],
		tagsFilter: undefined,
		testNamePattern: undefined,
		testTimeout: TIMEOUT_MS,
	},
	importFile: () => import('nanoflare-test-file'),
};

function flatten(
	tasks: Array<Task>,
	prefix: string,
	out: Array<HarnessTaskResult>,
): void {
	for (const task of tasks) {
		const name = prefix ? `${prefix} > ${task.name}` : task.name;
		if (task.type === 'test') {
			out.push({
				error: task.result?.errors?.[0]?.message,
				name,
				state: task.result?.state ?? 'skip',
			});
		} else if (task.type === 'suite') {
			flatten(task.tasks, name, out);
		}
	}
}

export default {
	async fetch(): Promise<Response> {
		const files = await startTests([TEST_FILE_ID], runner);
		const results: Array<HarnessTaskResult> = [];
		flatten(files[0]?.tasks ?? [], '', results);
		return Response.json({ results });
	},
};
