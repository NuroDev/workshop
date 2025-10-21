/**
 * Encodes a cursor object to a Base64 string
 */
export function encodeCursor(data: Record<string, unknown>): string {
	const json = JSON.stringify(data);
	return btoa(json);
}

/**
 * Decodes a Base64 cursor string to an object
 *
 * Returns null if the cursor is invalid
 */
export function decodeCursor<T = Record<string, unknown>>(cursor: string): T | null {
	try {
		const json = atob(cursor);
		return JSON.parse(json) as T;
	} catch {
		return null;
	}
}
