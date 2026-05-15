import { customAlphabet } from 'nanoid';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
const nano = customAlphabet(ALPHABET, 22);

/**
 * Map of entity kinds to their short id prefix. The prefix is part of the
 * stored id so a value like `ext_a1b2…` is self-describing without a join.
 */
export const idPrefix = {
	apiKey: 'key',
	brandAsset: 'ast',
	extraction: 'ext',
} as const;

export type IdPrefix = (typeof idPrefix)[keyof typeof idPrefix];

/**
 * Generate a prefixed, URL-safe random id (22 alphanumeric chars after the
 * prefix). Backed by `nanoid`. Use {@link idPrefix} rather than raw strings
 * so the entity kinds stay consistent.
 *
 * @param prefix - One of the values from {@link idPrefix}.
 *
 * @returns String of the form `<prefix>_<22-char-id>`.
 */
export function generateId(prefix: IdPrefix): string {
	return `${prefix}_${nano()}`;
}
