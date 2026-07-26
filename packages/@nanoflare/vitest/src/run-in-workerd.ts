import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { bundleWorker } from '@nanoflare/bundle';
import { serve } from '@nanoflare/runtime';
import { Result, TaggedError } from 'better-result';

import { createHarnessSource, type HarnessRunResult } from './runner-harness';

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

	// The harness entry lives beside this package so `@vitest/runner` resolves
	// from our own dependencies rather than the user's project, while the test
	// file (imported by absolute path) still resolves its own imports.
	const harnessDir = await Result.tryPromise({
		catch: (cause) => new TestRunError({ cause, stage: 'preparing harness' }),
		try: () => mkdtemp(fileURLToPath(new URL('../.harness-', import.meta.url))),
	});
	if (Result.isError(harnessDir)) return Result.err(harnessDir.error);

	try {
		const harnessPath = `${harnessDir.value}/harness.mjs`;
		const written = await Result.tryPromise({
			catch: (cause) => new TestRunError({ cause, stage: 'preparing harness' }),
			try: () => writeFile(harnessPath, createHarnessSource(testFilePath), 'utf8'),
		});
		if (Result.isError(written)) return Result.err(written.error);

		// One bundle for harness + test file, so there is exactly one
		// `@vitest/runner` instance and the collector state is shared.
		const bundled = await bundleWorker({ cwd, entry: harnessPath });
		if (Result.isError(bundled)) {
			return Result.err(
				new TestRunError({ cause: bundled.error, stage: 'bundling' }),
			);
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
			return Result.err(
				new TestRunError({ cause: started.error, stage: 'startup' }),
			);
		}
		const runtime = started.value;

		try {
			return await Result.tryPromise({
				catch: (cause) =>
					new TestRunError({ cause, stage: 'collecting results' }),
				try: async () => {
					const response = await fetch(runtime.url);
					return (await response.json()) as HarnessRunResult;
				},
			});
		} finally {
			await runtime.dispose();
		}
	} finally {
		await rm(harnessDir.value, { force: true, recursive: true }).catch(() => {});
	}
}
