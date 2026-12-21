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

const PNG_SIGNATURE_START = 0x89504e47;
const JPEG_START_OF_IMAGE = 0xffd8;
const RIFF_TAG = 0x52494646;
const WEBP_TAG = 0x57454250;
const VP8_CHUNK_ID = 0x56503820;
const VP8L_CHUNK_ID = 0x5650384c;
const VP8X_CHUNK_ID = 0x56503858;

/**
 * Fetches an image and extracts its metadata by parsing the image format header.
 *
 * It supports PNG, JPEG, and WebP formats. It never fails: any fetch or parse problem, or
 * no response within 5 seconds, resolves to a 640x640 JPEG fallback.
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

function readImageHeader(buffer: ArrayBuffer): ImageMetadata {
	const view = new DataView(buffer);

	if (view.getUint32(0) === PNG_SIGNATURE_START)
		return {
			height: view.getUint32(20),
			mimeType: 'image/png',
			width: view.getUint32(16),
		};

	if (view.getUint16(0) === JPEG_START_OF_IMAGE) {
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

			const segmentLength = view.getUint16(offset);
			offset += segmentLength;
		}
	}

	// WebP: a RIFF header with the WEBP signature, then the first chunk at byte 12, whose
	// data starts at byte 20. Every value in the chunks is little-endian.
	if (view.getUint32(0) === RIFF_TAG && view.getUint32(8) === WEBP_TAG) {
		// `VP8 ` (lossy): a 3-byte frame tag, the start code `9d 01 2a`, then width and
		// height in the low 14 bits of a 16-bit value each.
		if (view.getUint32(12) === VP8_CHUNK_ID) {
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
		if (view.getUint32(12) === VP8L_CHUNK_ID) {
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
		if (view.getUint32(12) === VP8X_CHUNK_ID) {
			return {
				height: (view.getUint16(27, true) | (view.getUint8(29) << 16)) + 1,
				mimeType: 'image/webp',
				width: (view.getUint16(24, true) | (view.getUint8(26) << 16)) + 1,
			};
		}
	}

	return FALLBACK_METADATA;
}
