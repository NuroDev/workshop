import type { LogoFormat, LogoKind } from '~/lib/types';

/**
 * Build the content-addressed R2 key for a brand asset:
 *
 *   brands/<canonical-domain>/<kind>/<sha256>.<ext>
 *
 * Identical bytes uploaded for the same brand-kind dedupe to one R2 object,
 * which makes re-extractions cheap and idempotent.
 *
 * @param args.domain - Canonical brand domain.
 * @param args.kind   - Asset kind (`'logo' | 'icon' | 'mark' | 'symbol'`).
 * @param args.format - Asset file format (`'svg' | 'png' | …`).
 * @param args.hash   - Hex-encoded SHA-256 of the bytes.
 *
 * @returns The R2 object key to store under.
 */
export function assetKey(args: {
	domain: string;
	format: LogoFormat;
	hash: string;
	kind: LogoKind;
}): string {
	return `brands/${args.domain}/${args.kind}/${args.hash}.${args.format}`;
}

/**
 * SHA-256 a buffer and return its hex digest.
 *
 * Used to content-address asset uploads — see {@link assetKey}.
 *
 * @param bytes - The bytes to hash.
 *
 * @returns 64-character lowercase hex string.
 */
export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', bytes);

	let out = '';
	const view = new Uint8Array(digest);
	for (const byte of view) {
		out += byte.toString(16).padStart(2, '0');
	}

	return out;
}

/**
 * Upload bytes to R2 under `key`. No-op if the key already exists.
 *
 * The `If-None-Match: *` precondition means dedupe falls out of the
 * content-hash naming — repeated extractions of the same brand never
 * incur a re-upload.
 *
 * @param bucket - The R2 bucket binding (`ASSETS_BUCKET`).
 * @param key - The R2 object key, typically produced by {@link assetKey}.
 * @param bytes - Raw asset bytes.
 * @param contentType - MIME type to store as HTTP metadata.
 */
export async function putAsset(
	bucket: R2Bucket,
	key: string,
	bytes: ArrayBuffer,
	contentType: string,
): Promise<void> {
	await bucket.put(key, bytes, {
		httpMetadata: {
			contentType,
		},
		onlyIf: {
			etagDoesNotMatch: '*',
		},
	});
}

/**
 * Build the customer-facing URL for a stored asset.
 *
 * Always goes through the worker's `/v1/assets/{key+}` route rather than a
 * direct R2 URL so we can swap the storage backend later without breaking
 * consumers.
 *
 * @param publicOrigin - Origin from `env.PUBLIC_ORIGIN`, e.g. `https://brandbear.org`.
 * @param key - The R2 object key.
 *
 * @returns Absolute URL that returns the asset bytes.
 */
export function publicAssetUrl(publicOrigin: string, key: string): string {
	return `${publicOrigin.replace(/\/$/, '')}/v1/assets/${key}`;
}
