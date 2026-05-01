import { safeFetch } from '@result/fetch';

const FALLBACK_METADATA = {
	height: 640,
	mimeType: 'image/jpeg',
	width: 640,
} as const;

/**
 * Fetches an image and extracts its metadata by parsing the image format header.
 *
 * This function efficiently reads only the image metadata (header bytes) rather than
 * decoding the entire image, making it suitable for edge environments like Cloudflare
 * Workers. It supports PNG, JPEG, and WebP formats.
 *
 * @param url - The URL of the image to fetch and analyze
 *
 * @returns A promise resolving to an object containing the image width, height, and MIME type
 *
 * @example
 * ```ts
 * const metadata = await getImageMetadata('https://i.scdn.co/image/abc123');
 * console.log(`Image is ${metadata.width}x${metadata.height}px (${metadata.mimeType})`);
 * ```
 */
export async function getImageMetadata(url: string): Promise<{
	height: number;
	mimeType: string;
	width: number;
}> {
	const result = await safeFetch(url, { as: 'arrayBuffer' });
	if (result.isErr()) return FALLBACK_METADATA;

	const buffer = result.value;
	const view = new DataView(buffer);

	try {
		// PNG: Check for PNG signature and read dimensions
		if (view.getUint32(0) === 0x89504e47)
			return {
				height: view.getUint32(20),
				mimeType: 'image/png',
				width: view.getUint32(16),
			};

		// JPEG: Look for SOF0 marker
		if (view.getUint16(0) === 0xffd8) {
			let offset = 2;
			while (offset < buffer.byteLength) {
				const marker = view.getUint16(offset);
				offset += 2;

				// SOF0, SOF1, SOF2 markers contain dimensions
				if (marker >= 0xffc0 && marker <= 0xffc2)
					return {
						height: view.getUint16(offset + 3),
						mimeType: 'image/jpeg',
						width: view.getUint16(offset + 5),
					};

				// Skip to next marker
				const segmentLength = view.getUint16(offset);
				offset += segmentLength;
			}
		}

		// WebP: Check for WEBP signature
		if (view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) {
			// VP8 lossless
			if (view.getUint32(12) === 0x56503820) {
				const bits = view.getUint32(23);
				return {
					height: ((bits >> 14) & 0x3fff) + 1,
					mimeType: 'image/webp',
					width: (bits & 0x3fff) + 1,
				};
			}

			// VP8L
			if (view.getUint32(12) === 0x5650384c) {
				const bits = view.getUint32(21);
				return {
					height: ((bits >> 14) & 0x3fff) + 1,
					mimeType: 'image/webp',
					width: (bits & 0x3fff) + 1,
				};
			}
		}

		return FALLBACK_METADATA;
	} catch {
		return FALLBACK_METADATA;
	}
}
