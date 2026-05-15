import { Result } from 'better-result';

export interface DomainError {
	code: 'empty' | 'invalid_chars' | 'invalid_label' | 'too_long' | 'too_short';
	message: string;
}

const MAX_DOMAIN_LENGTH = 253;
const MIN_DOMAIN_LENGTH = 3;

const LABEL_PATTERN = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Canonicalise a user-supplied domain string.
 *
 * - Lowercases.
 * - Strips protocol, path, port, query, fragment.
 * - Strips a single leading `www.` label.
 * - Validates label syntax against RFC 1035 (lowercased a-z, 0-9, hyphen,
 *   1–63 chars, no leading/trailing hyphen).
 *
 * IDN support and PSL-aware parsing (tldts) is intentionally deferred until
 * we hit a real case that needs it. See plans/decisions.md.
 *
 * @param input - Raw domain or URL string from a request param.
 *
 * @returns `Ok` with the canonical domain, or `Err` describing why it was
 *   rejected.
 */
export function canonicaliseDomain(input: string): Result<string, DomainError> {
	if (!input)
		return Result.err({
			code: 'empty',
			message: 'domain is required',
		});

	let value = input.trim().toLowerCase();
	if (value.includes('://')) {
		value = value.slice(value.indexOf('://') + 3);
	}

	const firstSlash = value.indexOf('/');
	if (firstSlash !== -1) value = value.slice(0, firstSlash);

	const atSign = value.lastIndexOf('@');
	if (atSign !== -1) value = value.slice(atSign + 1);

	const portIdx = value.indexOf(':');
	if (portIdx !== -1) value = value.slice(0, portIdx);

	if (value.startsWith('www.')) value = value.slice(4);

	if (value.length < MIN_DOMAIN_LENGTH)
		return Result.err({
			code: 'too_short',
			message: 'domain is too short',
		});

	if (value.length > MAX_DOMAIN_LENGTH)
		return Result.err({
			code: 'too_long',
			message: 'domain is too long',
		});

	const labels = value.split('.');
	if (labels.length < 2)
		return Result.err({
			code: 'invalid_label',
			message: 'domain must have a TLD',
		});

	for (const label of labels) {
		if (!LABEL_PATTERN.test(label)) {
			return Result.err({
				code: 'invalid_label',
				message: `invalid label "${label}"`,
			});
		}
	}

	return Result.ok(value);
}

/**
 * Build the canonical `https://<domain>/` origin used for the homepage fetch.
 *
 * @param canonical - Output of {@link canonicaliseDomain}.
 */
export function homepageUrl(canonical: string): string {
	return `https://${canonical}/`;
}

/**
 * Resolve a possibly-relative URL against a homepage origin.
 *
 * Wraps `new URL(href, base)` with a try/catch so malformed inputs become
 * `null` instead of throwing.
 *
 * @param base - Absolute URL to resolve against (typically the page URL).
 * @param href - Absolute or relative URL from the page.
 *
 * @returns Absolute URL string, or `null` if it cannot be parsed.
 */
export function resolveUrl(base: string, href: string): string | null {
	try {
		return new URL(href, base).toString();
	} catch {
		return null;
	}
}
