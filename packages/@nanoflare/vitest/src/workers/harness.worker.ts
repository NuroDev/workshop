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

/**
 * A node in the collected task tree, mirroring `@vitest/runner`'s shape but
 * free of the circular `file`/`suite` back-references, so it survives JSON.
 */
interface HarnessNode {
	error?: string;
	name: string;
	state?: string;
	tasks?: Array<HarnessNode>;
	type: 'suite' | 'test';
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

/** Converts the runner's task tree into a serialisable one. */
function toNodes(tasks: Array<Task>): Array<HarnessNode> {
	return tasks.map((task) => {
		if (task.type === 'suite') {
			return { name: task.name, tasks: toNodes(task.tasks), type: 'suite' };
		}
		return {
			error: task.result?.errors?.[0]?.message,
			name: task.name,
			state: task.result?.state ?? 'skip',
			type: 'test',
		};
	});
}

export default {
	async fetch(): Promise<Response> {
		const files = await startTests([TEST_FILE_ID], runner);
		const file = files[0];
		return Response.json({
			// A file that fails to import or collect has no tasks, so without
			// this the run would report zero tests and a green file.
			error:
				file?.result?.state === 'fail'
					? (file.result.errors?.[0]?.message ?? 'the test file failed to load')
					: undefined,
			tasks: toNodes(file?.tasks ?? []),
		});
	},
};
