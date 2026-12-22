import type { StandardSchemaV1 } from '@standard-schema/spec';
import { matchError } from 'better-result';
import type { Result } from 'better-result';
import { describe, expectTypeOf, it } from 'vite-plus/test';

import { JsonParseError, JsonValidationError, safeJsonParse } from '#/json.ts';
import type { JsonError } from '#/json.ts';
import { CountSchema, UserSchema, getError } from '#/tests/helpers.ts';
import type { User } from '#/tests/helpers.ts';

const AsyncSchema: StandardSchemaV1<unknown, unknown> = {
	'~standard': {
		validate: async (value) => ({
			value,
		}),
		vendor: 'test',
		version: 1,
	},
};

describe('safeJsonParse', () => {
	it.for([
		{
			expected: {
				id: '1',
			},
			text: '{"id":"1"}',
		},
		{
			expected: [1, 2],
			text: '[1,2]',
		},
		{
			expected: 'a',
			text: '"a"',
		},
		{
			expected: null,
			text: 'null',
		},
	])('parses `$text`', ({ expected, text }, { expect }) => {
		expect(safeJsonParse(text).unwrapOr(undefined)).toEqual(expected);
	});

	it('returns `JsonParseError` with the text when it is not valid JSON', ({
		expect,
	}) => {
		const error = getError(safeJsonParse('not json'));

		expect(JsonParseError.is(error)).toBe(true);
		if (!JsonParseError.is(error)) return;

		expect(error.text).toBe('not json');
		expect(error.cause).toBeInstanceOf(SyntaxError);
		expect(error.message).toMatch(/^Failed to parse JSON: /u);
	});

	it('resolves to the validated value when the schema accepts it', ({ expect }) => {
		const result = safeJsonParse('{"id":"1","name":"a","extra":true}', UserSchema);

		expect(result.unwrapOr(undefined)).toEqual({
			id: '1',
			name: 'a',
		});
	});

	it('returns `JsonParseError` before validating when the text is not valid JSON', ({
		expect,
	}) => {
		const error = getError(safeJsonParse('{', UserSchema));

		expect(JsonParseError.is(error)).toBe(true);
	});

	it('returns `JsonValidationError` with the issues when the schema rejects the value', ({
		expect,
	}) => {
		const error = getError(safeJsonParse('{"id":1,"name":"a"}', UserSchema));

		expect(JsonValidationError.is(error)).toBe(true);
		if (!JsonValidationError.is(error)) return;

		expect(error.issues.map((issue) => issue.path)).toEqual([['id']]);
		expect(error.value).toEqual({
			id: 1,
			name: 'a',
		});
	});

	it('returns `JsonValidationError` when the schema validates asynchronously', ({
		expect,
	}) => {
		const error = getError(safeJsonParse('{}', AsyncSchema));

		expect(JsonValidationError.is(error)).toBe(true);
		if (!JsonValidationError.is(error)) return;

		expect(error.message).toBe(
			'JSON failed validation: Schema validation must be synchronous',
		);
	});
});

describe('json errors', () => {
	it('describe a cause that is not an `Error`', ({ expect }) => {
		const error = new JsonParseError({
			cause: 'bad',
			text: '',
		});

		expect(error.message).toBe('Failed to parse JSON: bad');
	});

	it('match exhaustively over `JsonError`', ({ expect }) => {
		const errors: Array<JsonError> = [
			new JsonParseError({
				cause: new Error('x'),
				text: '',
			}),
			new JsonValidationError({
				issues: [
					{
						message: 'x',
					},
				],
				value: null,
			}),
		];

		const tags = errors.map((error) =>
			matchError(error, {
				JsonParseError: () => 'parse',
				JsonValidationError: () => 'validation',
			}),
		);

		expect(tags).toEqual(['parse', 'validation']);
	});
});

describe('safeJsonParse types', () => {
	it('narrow the result to the schema', () => {
		expectTypeOf(safeJsonParse('')).toEqualTypeOf<Result<unknown, JsonParseError>>();
		expectTypeOf(safeJsonParse('', UserSchema)).toEqualTypeOf<
			Result<User, JsonError>
		>();
	});

	it('narrow the success type to the schema output', () => {
		expectTypeOf(safeJsonParse('', CountSchema)).toEqualTypeOf<
			Result<{ count: number }, JsonError>
		>();
	});

	it('accept only text and a Standard Schema', () => {
		expectTypeOf(safeJsonParse).toBeCallableWith('{}');
		expectTypeOf(safeJsonParse).toBeCallableWith('{}', UserSchema);
		// @ts-expect-error -- Only text parses as JSON.
		expectTypeOf(safeJsonParse).toBeCallableWith(new ArrayBuffer(0));
		expectTypeOf(safeJsonParse).toBeCallableWith('{}', {
			// @ts-expect-error -- A plain object is not a Standard Schema.
			id: 'string',
		});
	});
});
