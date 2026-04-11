/**
 * Check if a MIME type matches any of the allowed file type patterns.
 * Supports exact matches (e.g. `image/png`) and wildcards (e.g. `image/*`).
 */
export function isFileTypeAllowed(
	mimeType: string,
	allowedTypes: Array<string>,
): boolean {
	if (allowedTypes.length === 0) return true;

	const normalized = mimeType.toLowerCase();

	return allowedTypes.some((pattern) => {
		const normalizedPattern = pattern.toLowerCase();

		if (normalizedPattern === '*' || normalizedPattern === '*/*') return true;

		if (normalizedPattern.endsWith('/*')) {
			const prefix = normalizedPattern.slice(0, -1);
			return normalized.startsWith(prefix);
		}

		return normalized === normalizedPattern;
	});
}
