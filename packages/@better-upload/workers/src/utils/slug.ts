/**
 * Slugify a filename for use as part of an R2 object key.
 * Preserves the file extension, lowercases, strips accents,
 * replaces spaces/special chars with dashes, and collapses runs of dashes.
 */
export function createSlug(filename: string): string {
	const dotIndex = filename.lastIndexOf('.');
	const name = dotIndex > 0 ? filename.slice(0, dotIndex) : filename;
	const ext = dotIndex > 0 ? filename.slice(dotIndex) : '';

	const slug = name
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');

	return `${slug}${ext.toLowerCase()}`;
}

/**
 * Generate a unique R2 object key for a file.
 */
export function generateDefaultKey(filename: string, prefix: string): string {
	const slug = createSlug(filename);
	const uuid = crypto.randomUUID();
	return `${prefix}${uuid}-${slug}`;
}
