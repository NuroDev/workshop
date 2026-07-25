import { z } from 'zod';

/**
 * Configuration for a single worker served by the nanoflare dev server.
 *
 * This schema is the single source of truth: the CLI, the dev server, and the
 * runtime all derive their types from it.
 */
export const NanoflareConfigSchema = z.object({
	/**
	 * Workers compatibility date (`YYYY-MM-DD`). Defaults to the latest date
	 * supported by the installed `workerd` binary.
	 */
	compatibilityDate: z.iso.date().optional(),
	/** Workers compatibility flags, e.g. `nodejs_compat`. */
	compatibilityFlags: z.array(z.string().min(1)).default([]),
	/** Path to the worker entry module, relative to the project directory. */
	entry: z.string().min(1),
	/** Host the dev server listens on. */
	host: z.string().min(1).default('localhost'),
	/** Worker name, used for service names and the bundle output directory. */
	name: z
		.string()
		.regex(
			/^[a-z0-9][a-z0-9_-]*$/,
			'worker names must be lowercase alphanumeric, optionally with dashes or underscores',
		)
		.default('worker'),
	/** Port the dev server listens on. `0` picks a free ephemeral port. */
	port: z.int().min(0).max(65_535).default(8787),
});

export type NanoflareConfig = z.output<typeof NanoflareConfigSchema>;
export type NanoflareConfigInput = z.input<typeof NanoflareConfigSchema>;
