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

import { startTests } from '@vitest/runner';

/**
 * Placeholder id for the spec; the Node side knows the real path.
 *
 * The `import()` below must use this as a **literal**, not this constant: a
 * dynamic import of a variable cannot be statically resolved, so the test
 * file would not be bundled and nothing would run.
 */
const TEST_FILE_ID = 'nanoflare-test-file';

interface HarnessTaskResult {
	error?: string;
	name: string;
	state: string;
}

interface RunnerTask {
	name: string;
	result?: { errors?: Array<{ message?: string }>; state?: string };
	tasks?: Array<RunnerTask>;
	type: string;
}

const runner = {
	config: {
		hookTimeout: 10_000,
		maxConcurrency: 1,
		retry: 0,
		sequence: {},
		testTimeout: 10_000,
	},
	importFile: (): Promise<unknown> => import('nanoflare-test-file'),
};

function flatten(
	tasks: Array<RunnerTask>,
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
		} else if (Array.isArray(task.tasks)) {
			flatten(task.tasks, name, out);
		}
	}
}

export default {
	async fetch(): Promise<Response> {
		const files = await startTests([TEST_FILE_ID], runner as never);
		const results: Array<HarnessTaskResult> = [];
		flatten((files[0]?.tasks ?? []) as Array<RunnerTask>, '', results);
		return Response.json({ results });
	},
};
