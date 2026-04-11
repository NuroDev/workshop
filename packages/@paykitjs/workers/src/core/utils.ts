/**
 * Generate a unique ID using Web Crypto API (Workers-compatible).
 */
export function generateId(): string {
	return crypto.randomUUID();
}

/**
 * Compute a SHA-256 hash of the given string using Web Crypto API.
 * Used for plan change detection during product sync.
 */
export async function sha256(input: string): Promise<string> {
	const encoded = new TextEncoder().encode(input);
	const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
	const hashArray = Array.from(new Uint8Array(hashBuffer));
	return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Convert a camelCase string to kebab-case.
 */
export function toKebabCase(str: string): string {
	return str.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/**
 * Sleep for the given number of milliseconds.
 */
export function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(resolve, ms);
	});
}
