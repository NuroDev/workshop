import { Result, TaggedError } from 'better-result';
import { build, type BuildOptions, type InputOptions } from 'rolldown';

/** Bundling failed (missing entry, syntax error, unresolved import, ...). */
export class BundleError extends TaggedError('BundleError')<{
	cause: unknown;
	entry: string;
	message: string;
}>() {
	constructor(args: { cause: unknown; entry: string }) {
		const causeMessage =
			args.cause instanceof Error ? args.cause.message : String(args.cause);
		super({
			cause: args.cause,
			entry: args.entry,
			message: `Could not bundle worker entry "${args.entry}": ${causeMessage}`,
		});
	}
}

export interface BundleWorkerOptions {
	/**
	 * Module specifiers to redirect, e.g. to replace a dependency that is
	 * unusable inside workerd with a stub.
	 */
	alias?: Record<string, string>;
	/** Directory the entry is resolved against. Defaults to `process.cwd()`. */
	cwd?: string;
	/** Entry module path, absolute or relative to `cwd`. */
	entry: string;
	/** Extra module specifiers to leave unbundled. */
	external?: Array<RegExp | string>;
	/**
	 * Fields to fall back on for packages without an `exports` map. Defaults
	 * to `['module', 'main']`.
	 */
	mainFields?: Array<string>;
	/** Minify the output. Defaults to `false`. */
	minify?: boolean;
}

/**
 * Input-level Rolldown options shared by every worker bundle: workerd-flavoured
 * resolution and `cloudflare:`/`node:` left external (workerd provides them).
 *
 * Exposed separately from {@link workerBuildOptions} so callers that drive
 * Rolldown themselves — a watcher, for instance — resolve modules exactly the
 * way a one-shot bundle does, without inheriting its output settings.
 */
export function workerInputOptions(options: BundleWorkerOptions): InputOptions {
	return {
		cwd: options.cwd ?? process.cwd(),
		external: [/^cloudflare:/, /^node:/, ...(options.external ?? [])],
		input: options.entry,
		platform: 'neutral',
		resolve: {
			alias: options.alias,
			conditionNames: ['workerd', 'worker', 'browser', 'import', 'default'],
			// The `neutral` platform ignores legacy entry fields, so any
			// dependency without an `exports` map would silently go unresolved
			// and be externalised — which only surfaces as a missing module at
			// runtime inside workerd.
			mainFields: options.mainFields ?? ['module', 'main'],
		},
	};
}

/**
 * Full one-shot build options: {@link workerInputOptions} plus a single
 * in-memory ES module output, since a worker has exactly one main module.
 */
export function workerBuildOptions(options: BundleWorkerOptions): BuildOptions {
	return {
		...workerInputOptions(options),
		output: {
			codeSplitting: false,
			format: 'esm',
			minify: options.minify ?? false,
		},
		// Keep the bundle in memory: callers want the code, not a build artifact.
		write: false,
	};
}

/**
 * Bundles a worker entry and returns the code, ready to hand to
 * `@nanoflare/runtime` as a `WorkerSource`.
 *
 * Nothing is written to disk.
 */
export async function bundleWorker(
	options: BundleWorkerOptions,
): Promise<Result<string, BundleError>> {
	return Result.tryPromise({
		catch: (cause) => new BundleError({ cause, entry: options.entry }),
		try: async () => {
			const result = await build(workerBuildOptions(options));
			const chunk = result.output.find((item) => item.type === 'chunk');
			if (chunk === undefined) {
				throw new Error('the bundle produced no JavaScript chunk');
			}
			return chunk.code;
		},
	});
}
