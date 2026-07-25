import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { Result, TaggedError } from 'better-result';

/** Entry candidates probed, in order, when no entry is given on the CLI. */
export const DEFAULT_ENTRY_CANDIDATES = [
	'src/index.ts',
	'src/index.js',
	'index.ts',
	'index.js',
];

/** No worker entry module could be found. */
export class EntryNotFoundError extends TaggedError('EntryNotFoundError')<{
	candidates: Array<string>;
	message: string;
}>() {
	constructor(args: { candidates: Array<string>; explicit: boolean }) {
		super({
			candidates: args.candidates,
			message: args.explicit
				? `Entry ${args.candidates[0]} does not exist.`
				: `No worker entry found. Pass one explicitly (\`nanoflare dev <entry>\`) or create one of: ${args.candidates.join(', ')}.`,
		});
	}
}

/**
 * Resolves the worker entry module: an explicit path if given (validated to
 * exist), otherwise the first existing {@link DEFAULT_ENTRY_CANDIDATES}.
 */
export function resolveEntry(
	cwd: string,
	entry?: string,
): Result<string, EntryNotFoundError> {
	const base = pathToFileURL(`${cwd}/`);
	if (entry !== undefined) {
		if (existsSync(new URL(entry, base))) return Result.ok(entry);
		return Result.err(
			new EntryNotFoundError({ candidates: [entry], explicit: true }),
		);
	}
	for (const candidate of DEFAULT_ENTRY_CANDIDATES) {
		if (existsSync(new URL(candidate, base))) return Result.ok(candidate);
	}
	return Result.err(
		new EntryNotFoundError({ candidates: DEFAULT_ENTRY_CANDIDATES, explicit: false }),
	);
}
