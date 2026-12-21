import { safeFetch } from '@nurodev/workers-utils/fetch';
import { Result } from 'better-result';

interface ImageMetadata {
	height: number;
	mimeType: string;
	width: number;
}

const FALLBACK_METADATA = {
	height: 640,
	mimeType: 'image/jpeg',
	width: 640,
} as const satisfies ImageMetadata;

const FETCH_TIMEOUT_MS = 5_000;

/**
 * Fetches an image and extracts its metadata by parsing the image format header.
 *
 * This function reads only the image metadata (header bytes) instead of decoding the
 * entire image, so it suits edge environments like Cloudflare Workers. It supports PNG,
 * JPEG, and WebP formats. It never fails: any fetch or parse problem, or no response
 * within 5 seconds, resolves to a 640x640 JPEG fallback.
 *
 * ```ts
 * const metadata = await getImageMetadata('https://i.scdn.co/image/abc123');
 * console.log(
 * 	`Image is ${metadata.width}x${metadata.height}px (${metadata.mimeType})`,
 * );
 * ```
 *
 * @param url - The URL of the image to fetch and analyze
 * @returns A promise resolving to an object containing the image width, height, and MIME
 *   type
 */
export async function getImageMetadata(url: string): Promise<ImageMetadata> {
	const result = await safeFetch(url, {
		as: 'arrayBuffer',
		timeout: FETCH_TIMEOUT_MS,
	});
	if (result.isErr()) return FALLBACK_METADATA;

	const buffer = result.value;
	return Result.try(() => readImageHeader(buffer)).unwrapOr(FALLBACK_METADATA);
}

// `DataView` reads throw a `RangeError` past the end of the buffer, which
// `getImageMetadata` turns into the fallback.
function readImageHeader(buffer: ArrayBuffer): ImageMetadata {
	const view = new DataView(buffer);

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

	// WebP: a RIFF header with the WEBP signature, then the first chunk at byte 12, whose
	// data starts at byte 20. Every value in the chunks is little-endian.
	if (view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) {
		// `VP8 ` (lossy): a 3-byte frame tag, the start code `9d 01 2a`, then width and
		// height in the low 14 bits of a 16-bit value each.
		if (view.getUint32(12) === 0x56503820) {
			if (view.getUint16(23) !== 0x9d01 || view.getUint8(25) !== 0x2a)
				return FALLBACK_METADATA;

			return {
				height: view.getUint16(28, true) & 0x3fff,
				mimeType: 'image/webp',
				width: view.getUint16(26, true) & 0x3fff,
			};
		}

		// `VP8L` (lossless): the signature `2f`, then width minus one and height minus one
		// in the low 28 bits of a 32-bit value, 14 bits each.
		if (view.getUint32(12) === 0x5650384c) {
			if (view.getUint8(20) !== 0x2f) return FALLBACK_METADATA;

			const bits = view.getUint32(21, true);
			return {
				height: ((bits >> 14) & 0x3fff) + 1,
				mimeType: 'image/webp',
				width: (bits & 0x3fff) + 1,
			};
		}

		// `VP8X` (extended): flags and reserved bytes, then canvas width minus one and
		// height minus one as 24-bit values.
		if (view.getUint32(12) === 0x56503858) {
			return {
				height: (view.getUint16(27, true) | (view.getUint8(29) << 16)) + 1,
				mimeType: 'image/webp',
				width: (view.getUint16(24, true) | (view.getUint8(26) << 16)) + 1,
			};
		}
	}

	return FALLBACK_METADATA;
}
