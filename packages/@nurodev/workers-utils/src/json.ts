import type { StandardSchemaV1 } from '@standard-schema/spec';
import { Result, TaggedError } from 'better-result';

/**
 * {@link JSON.parse} threw because the text is not valid JSON.
 */
export class JsonParseError extends TaggedError('JsonParseError')<{
	cause: unknown;
	message: string;
	text: string;
}> {
	constructor(args: { cause: unknown; text: string }) {
		super({
			cause: args.cause,
			message: `Failed to parse JSON: ${args.cause instanceof Error ? args.cause.message : String(args.cause)}`,
			text: args.text,
		});
	}
}

/**
 * The `schema` passed to {@link safeJsonParse} rejected the parsed value.
 */
export class JsonValidationError extends TaggedError('JsonValidationError')<{
	issues: ReadonlyArray<StandardSchemaV1.Issue>;
	message: string;
	value: unknown;
}> {
	constructor(args: { issues: ReadonlyArray<StandardSchemaV1.Issue>; value: unknown }) {
		super({
			issues: args.issues,
			message: `JSON failed validation: ${args.issues.map((issue) => issue.message).join(', ')}`,
			value: args.value,
		});
	}
}

/**
 * Every error {@link safeJsonParse} can return. Use with `matchError` from `better-result`
 * for exhaustive handling.
 */
export type JsonError = JsonParseError | JsonValidationError;

/**
 * Parses `text` as JSON and returns the value inside a {@link Result}. Never throws.
 *
 * ```ts
 * const result = safeJsonParse('{"id":"1"}');
 * // Result<unknown, JsonParseError>
 * ```
 *
 * @param text The JSON text to parse
 * @returns `Ok` with the parsed value, or `Err(JsonParseError)`
 */
export function safeJsonParse(text: string): Result<unknown, JsonParseError>;

/**
 * Parses `text` as JSON, then validates the value against a [Standard
 * Schema](https://standardschema.dev), such as a Zod schema. Never throws.
 *
 * The schema must validate synchronously. A schema that returns a `Promise` resolves to
 * `Err(JsonValidationError)`.
 *
 * ```ts
 * import { z } from 'zod';
 *
 * const result = safeJsonParse(body, z.object({ id: z.string() }));
 * // Result<{ id: string }, JsonParseError | JsonValidationError>
 * ```
 *
 * @param text The JSON text to parse
 * @param schema The schema the parsed value must match
 * @returns `Ok` with the schema's output, or `Err` with the parse or validation failure
 */
export function safeJsonParse<S extends StandardSchemaV1>(
	text: string,
	schema: S,
): Result<StandardSchemaV1.InferOutput<S>, JsonError>;

/**
 * Implements {@link safeJsonParse} over the widest result type.
 */
export function safeJsonParse(
	text: string,
	schema?: StandardSchemaV1,
): Result<unknown, JsonError> {
	const parsed = Result.try({
		catch: (cause) => new JsonParseError({ cause, text }),
		try: () => {
			// `JSON.parse` returns `any`, so the value is typed `unknown` until the schema parses it.
			const value: unknown = JSON.parse(text);
			return value;
		},
	});
	if (parsed.isErr()) return Result.err(parsed.error);
	if (!schema) return Result.ok(parsed.value);

	const validation = schema['~standard'].validate(parsed.value);
	if ('then' in validation) {
		return Result.err(
			new JsonValidationError({
				issues: [{ message: 'Schema validation must be synchronous' }],
				value: parsed.value,
			}),
		);
	}
	if (validation.issues) {
		return Result.err(
			new JsonValidationError({
				issues: validation.issues,
				value: parsed.value,
			}),
		);
	}

	return Result.ok(validation.value);
}
