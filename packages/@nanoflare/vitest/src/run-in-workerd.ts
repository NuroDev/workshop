import { fileURLToPath, pathToFileURL } from 'node:url';

import { bundleWorker } from '@nanoflare/bundle';
import { serve } from '@nanoflare/runtime';
import { Result, TaggedError } from 'better-result';

import { resolveHarnessPath, TEST_FILE_SPECIFIER } from './harness-path';

/**
 * A node in the collected task tree, free of the circular back-references
 * `@vitest/runner` puts on real tasks so it can cross the wire as JSON.
 */
export interface HarnessNode {
	/** Failure message, when a test did not pass. */
	error?: string;
	name: string;
	/** Present on tests only. */
	state?: string;
	/** Present on suites only. */
	tasks?: Array<HarnessNode>;
	type: 'suite' | 'test';
}

export interface HarnessRunResult {
	/** Set when the file itself failed to import or collect. */
	error?: string;
	tasks: Array<HarnessNode>;
}

/** Running a test file inside workerd failed before any test could report. */
export class TestRunError extends TaggedError('TestRunError')<{
	cause: unknown;
	message: string;
	stage: string;
}>() {
	constructor(args: { cause: unknown; stage: string }) {
		const causeMessage =
			args.cause instanceof Error ? args.cause.message : String(args.cause);
		super({
			cause: args.cause,
			message: `Could not run tests in workerd (${args.stage}): ${causeMessage}`,
			stage: args.stage,
		});
	}
}

export interface RunTestFileOptions {
	/** Extra Workers compatibility flags for the test worker. */
	compatibilityFlags?: Array<string>;
	/** Directory the entry is resolved against. Defaults to `process.cwd()`. */
	cwd?: string;
	/** Path to the test file, absolute or relative to `cwd`. */
	entry: string;
}

/**
 * Bundles a test file together with the `@vitest/runner` harness, runs it
 * inside workerd, and returns the collected results.
 *
 * This is the execution core a Vitest pool is built on: one bundle, one
 * workerd process, results back over HTTP. Keeping it separate means the
 * mechanism is testable without a pool in the loop.
 */
export async function runTestFileInWorkerd(
	options: RunTestFileOptions,
): Promise<Result<HarnessRunResult, TestRunError>> {
	const cwd = options.cwd ?? process.cwd();
	const testFilePath = fileURLToPath(new URL(options.entry, pathToFileURL(`${cwd}/`)));

	// One bundle for harness + test file, so there is exactly one
	// `@vitest/runner` instance and the collector state is shared. The harness
	// is bundled from this package so `@vitest/runner` resolves from our own
	// dependencies, while the test file is injected by alias.
	const bundled = await bundleWorker({
		alias: { [TEST_FILE_SPECIFIER]: testFilePath },
		cwd,
		entry: resolveHarnessPath(),
	});
	if (Result.isError(bundled)) {
		return Result.err(new TestRunError({ cause: bundled.error, stage: 'bundling' }));
	}

	const started = await serve({
		onStderrLine: () => {},
		onStdoutLine: () => {},
		workers: [
			{
				compatibilityFlags: options.compatibilityFlags ?? ['nodejs_compat'],
				name: 'nanoflare:test-runner',
				source: bundled.value,
			},
		],
	});
	if (Result.isError(started)) {
		return Result.err(new TestRunError({ cause: started.error, stage: 'startup' }));
	}
	const runtime = started.value;

	try {
		return await Result.tryPromise({
			catch: (cause) => new TestRunError({ cause, stage: 'collecting results' }),
			try: async () => {
				const response = await fetch(runtime.url);
				return (await response.json()) as HarnessRunResult;
			},
		});
	} finally {
		await runtime.dispose();
	}
}
