import type { StandardSchemaV1 } from '@standard-schema/spec';
import { Result, TaggedError } from 'better-result';

/**
 * A stored value failed its schema. `key` is the full stored key.
 */
export class DurableKVValidationError extends TaggedError('DurableKVValidationError')<{
	issues: ReadonlyArray<StandardSchemaV1.Issue>;
	key: string;
	message: string;
}> {
	constructor(args: { issues: ReadonlyArray<StandardSchemaV1.Issue>; key: string }) {
		super({
			issues: args.issues,
			key: args.key,
			message: `The value of \`${args.key}\` failed validation: ${args.issues.map((issue) => issue.message).join(', ')}`,
		});
	}
}

/**
 * Returns the output of `schema` for `stored`, the value of `key`.
 */
export function validateValue(
	key: string,
	stored: unknown,
	schema: StandardSchemaV1,
): Result<unknown, DurableKVValidationError> {
	return Result.try({
		catch: () =>
			new DurableKVValidationError({
				issues: [
					{
						message: 'The schema threw an error',
					},
				],
				key,
			}),
		try: (): StandardSchemaV1.Result<unknown> => {
			const validation = schema['~standard'].validate(stored);
			return 'then' in validation
				? {
						issues: [
							{
								message: 'Schema validation must be synchronous',
							},
						],
					}
				: validation;
		},
	}).andThen((validation) =>
		validation.issues
			? Result.err(
					new DurableKVValidationError({
						issues: validation.issues,
						key,
					}),
				)
			: Result.ok(validation.value),
	);
}
