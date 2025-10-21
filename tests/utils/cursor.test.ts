import { describe, expect, it } from 'vitest';

import { decodeCursor, encodeCursor } from '~/utils/cursor';

describe('utils', () => {
	describe('cursor', () => {
		describe('encodeCursor', () => {
			it('should encode simple object to base64 string', () => {
				const data = { id: 123 };

				const cursor = encodeCursor(data);

				expect(typeof cursor).toBe('string');
				expect(cursor).toBeTruthy();
			});

			it('should encode object with multiple properties', () => {
				const data = { id: 456, name: 'test', active: true };

				const cursor = encodeCursor(data);

				expect(typeof cursor).toBe('string');
				expect(cursor).toBeTruthy();
			});

			it('should encode object with date string', () => {
				const data = { id: 789, publishedAt: '2025-10-20T23:00:00.000Z' };

				const cursor = encodeCursor(data);

				expect(typeof cursor).toBe('string');
				expect(cursor).toBeTruthy();
			});

			it('should encode empty object', () => {
				const data = {};

				const cursor = encodeCursor(data);

				expect(typeof cursor).toBe('string');
				expect(cursor).toBeTruthy();
			});

			it('should produce different cursors for different data', () => {
				const data1 = { id: 100 };
				const data2 = { id: 200 };

				const cursor1 = encodeCursor(data1);
				const cursor2 = encodeCursor(data2);

				expect(cursor1).not.toBe(cursor2);
			});
		});

		describe('decodeCursor', () => {
			it('should decode cursor back to original object', () => {
				const originalData = { id: 123 };
				const cursor = encodeCursor(originalData);

				const decoded = decodeCursor<{ id: number }>(cursor);

				expect(decoded).toEqual(originalData);
			});

			it('should decode cursor with multiple properties', () => {
				const originalData = { id: 456, name: 'test', active: true };
				const cursor = encodeCursor(originalData);

				const decoded = decodeCursor(cursor);

				expect(decoded).toEqual(originalData);
			});

			it('should decode cursor with date string', () => {
				const originalData = { id: 789, publishedAt: '2025-10-20T23:00:00.000Z' };
				const cursor = encodeCursor(originalData);

				const decoded = decodeCursor(cursor);

				expect(decoded).toEqual(originalData);
			});

			it('should return null for invalid base64 string', () => {
				const invalidCursor = 'not-valid-base64!@#$';

				const decoded = decodeCursor(invalidCursor);

				expect(decoded).toBeNull();
			});

			it('should return null for valid base64 but invalid JSON', () => {
				const invalidCursor = btoa('not valid json {');

				const decoded = decodeCursor(invalidCursor);

				expect(decoded).toBeNull();
			});

			it('should return null for empty string', () => {
				const decoded = decodeCursor('');

				expect(decoded).toBeNull();
			});

			it('should handle type parameter correctly', () => {
				const originalData = { id: 999, title: 'Test Event' };
				const cursor = encodeCursor(originalData);

				const decoded = decodeCursor<{ id: number; title: string }>(cursor);

				expect(decoded).toEqual(originalData);
				if (decoded) {
					expect(typeof decoded.id).toBe('number');
					expect(typeof decoded.title).toBe('string');
				}
			});
		});

		describe('encodeCursor and decodeCursor round-trip', () => {
			it('should maintain data integrity through encode/decode cycle', () => {
				const originalData = {
					id: 12345,
					publishedAt: '2025-10-20T23:00:00.000Z',
					title: 'Test Article',
					count: 42,
				};

				const cursor = encodeCursor(originalData);
				const decoded = decodeCursor(cursor);

				expect(decoded).toEqual(originalData);
			});

			it('should handle nested objects', () => {
				const originalData = {
					id: 100,
					meta: {
						page: 5,
						limit: 20,
					},
				};

				const cursor = encodeCursor(originalData);
				const decoded = decodeCursor(cursor);

				expect(decoded).toEqual(originalData);
			});

			it('should handle arrays in data', () => {
				const originalData = {
					id: 200,
					tags: ['tag1', 'tag2', 'tag3'],
				};

				const cursor = encodeCursor(originalData);
				const decoded = decodeCursor(cursor);

				expect(decoded).toEqual(originalData);
			});

			it('should handle null values in data', () => {
				const originalData = {
					id: 300,
					optionalField: null,
				};

				const cursor = encodeCursor(originalData);
				const decoded = decodeCursor(cursor);

				expect(decoded).toEqual(originalData);
			});
		});
	});
});
