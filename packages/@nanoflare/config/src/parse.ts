import { Result, TaggedError } from 'better-result';
import { z } from 'zod';

import { type NanoflareConfig, NanoflareConfigSchema } from './schema';

/** The provided configuration failed validation against {@link NanoflareConfigSchema}. */
export class ConfigError extends TaggedError('ConfigError')<{
	issues: Array<z.core.$ZodIssue>;
	message: string;
}>() {
	constructor(args: { error: z.ZodError }) {
		super({
			issues: args.error.issues,
			message: z.prettifyError(args.error),
		});
	}
}

/**
 * Validates raw configuration (CLI flags, a config file, etc.) and applies
 * defaults.
 */
export function parseConfig(input: unknown): Result<NanoflareConfig, ConfigError> {
	const parsed = NanoflareConfigSchema.safeParse(input);
	if (!parsed.success) {
		return Result.err(new ConfigError({ error: parsed.error }));
	}
	return Result.ok(parsed.data);
}
