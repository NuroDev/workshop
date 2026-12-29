/**
 * The headers of `public/_headers`, which Cloudflare adds to static files only. A page
 * that the Worker renders must set them itself.
 */
export const SECURITY_HEADERS = {
	'Referrer-Policy': `origin-when-cross-origin`,
	'Strict-Transport-Security': `max-age=31536000`,
	'X-Content-Type-Options': `nosniff`,
	'X-DNS-Prefetch-Control': `on`,
	'X-Frame-Options': `DENY`,
} as const satisfies Record<string, string>;
