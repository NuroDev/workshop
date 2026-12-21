import { http, HttpResponse } from 'msw/http';
import { describe, it, onTestFinished, vi } from 'vite-plus/test';

import { server } from '#/tests/mocks/server.ts';
import { getImageMetadata } from '#/utils/image-metadata.ts';

function pngFixture(width: number, height: number): ArrayBuffer {
	const buffer = new ArrayBuffer(24);
	const view = new DataView(buffer);
	view.setUint32(0, 0x89504e47);
	view.setUint32(16, width);
	view.setUint32(20, height);
	return buffer;
}

function jpegFixture(width: number, height: number): ArrayBuffer {
	// Layout: SOI (0xffd8) + SOF0 marker (0xffc0) at offset 2.
	// After marker, `getImageMetadata` reads height at offset+3, width at offset+5
	// where `offset` is the byte after the marker (byte 4).
	const buffer = new ArrayBuffer(16);
	const view = new DataView(buffer);
	view.setUint16(0, 0xffd8);
	view.setUint16(2, 0xffc0);
	view.setUint16(7, height);
	view.setUint16(9, width);
	return buffer;
}

function jpegWithSegmentFixture(width: number, height: number): ArrayBuffer {
	// Layout: SOI, then an APP0 segment of length 4 at offset 2, then SOF0 at offset 8.
	const buffer = new ArrayBuffer(20);
	const view = new DataView(buffer);
	view.setUint16(0, 0xffd8);
	view.setUint16(2, 0xffe0);
	view.setUint16(4, 4);
	view.setUint16(8, 0xffc0);
	view.setUint16(13, height);
	view.setUint16(15, width);
	return buffer;
}

// The header bytes of real WebP files that `cwebp` 1.6.0 encoded, up to the last byte
// that holds a dimension. Each starts with the RIFF header: `RIFF`, the file size, `WEBP`.

// A lossy 300x200 image: the `VP8 ` chunk header, a 3-byte frame tag, the start code
// `9d 01 2a`, then width and height as 16-bit little-endian values.
const WEBP_LOSSY_HEADER = Uint8Array.of(
	0x52,
	0x49,
	0x46,
	0x46,
	0x78,
	0x02,
	0x00,
	0x00,
	0x57,
	0x45,
	0x42,
	0x50,
	0x56,
	0x50,
	0x38,
	0x20,
	0x6c,
	0x02,
	0x00,
	0x00,
	0x90,
	0x1c,
	0x00,
	0x9d,
	0x01,
	0x2a,
	0x2c,
	0x01,
	0xc8,
	0x00,
);

// A lossless 401x123 image: the `VP8L` chunk header, the signature `2f`, then width minus
// one and height minus one in 14 bits each of a 32-bit little-endian value.
const WEBP_LOSSLESS_HEADER = Uint8Array.of(
	0x52,
	0x49,
	0x46,
	0x46,
	0x6a,
	0x00,
	0x00,
	0x00,
	0x57,
	0x45,
	0x42,
	0x50,
	0x56,
	0x50,
	0x38,
	0x4c,
	0x5e,
	0x00,
	0x00,
	0x00,
	0x2f,
	0x90,
	0x81,
	0x1e,
	0x00,
);

// An extended 301x203 image with alpha: the `VP8X` chunk header, flags and reserved
// bytes, then canvas width minus one and height minus one as 24-bit little-endian values.
const WEBP_EXTENDED_HEADER = Uint8Array.of(
	0x52,
	0x49,
	0x46,
	0x46,
	0xf0,
	0x00,
	0x00,
	0x00,
	0x57,
	0x45,
	0x42,
	0x50,
	0x56,
	0x50,
	0x38,
	0x58,
	0x0a,
	0x00,
	0x00,
	0x00,
	0x10,
	0x00,
	0x00,
	0x00,
	0x2c,
	0x01,
	0x00,
	0xca,
	0x00,
	0x00,
);

function withByte(header: Uint8Array, offset: number, value: number): Uint8Array {
	const copy = header.slice();
	copy[offset] = value;
	return copy;
}

const URL_PATTERN = 'https://example.com/*';

describe('getImageMetadata', () => {
	it('parses PNG dimensions', async ({ expect }) => {
		server.use(
			http.get(URL_PATTERN, () => HttpResponse.arrayBuffer(pngFixture(300, 200))),
		);

		const result = await getImageMetadata('https://example.com/image.png');
		expect(result).toEqual({
			height: 200,
			mimeType: 'image/png',
			width: 300,
		});
	});

	it('parses JPEG dimensions from SOF0 marker', async ({ expect }) => {
		server.use(
			http.get(URL_PATTERN, () => HttpResponse.arrayBuffer(jpegFixture(640, 480))),
		);

		const result = await getImageMetadata('https://example.com/image.jpg');
		expect(result).toEqual({
			height: 480,
			mimeType: 'image/jpeg',
			width: 640,
		});
	});

	it('skips JPEG segments before the SOF0 marker', async ({ expect }) => {
		server.use(
			http.get(URL_PATTERN, () =>
				HttpResponse.arrayBuffer(jpegWithSegmentFixture(640, 480)),
			),
		);

		const result = await getImageMetadata('https://example.com/image.jpg');
		expect(result).toEqual({
			height: 480,
			mimeType: 'image/jpeg',
			width: 640,
		});
	});

	it.for([
		{
			header: WEBP_LOSSY_HEADER,
			height: 200,
			name: 'lossy (VP8)',
			width: 300,
		},
		{
			header: WEBP_LOSSLESS_HEADER,
			height: 123,
			name: 'lossless (VP8L)',
			width: 401,
		},
		{
			header: WEBP_EXTENDED_HEADER,
			height: 203,
			name: 'extended (VP8X)',
			width: 301,
		},
	])('parses $name WebP dimensions', async ({ header, height, width }, { expect }) => {
		server.use(http.get(URL_PATTERN, () => HttpResponse.arrayBuffer(header.buffer)));

		const result = await getImageMetadata('https://example.com/image.webp');
		expect(result).toEqual({
			height,
			mimeType: 'image/webp',
			width,
		});
	});

	it.for([
		{
			header: WEBP_LOSSY_HEADER.slice(0, -1),
			name: 'a truncated lossy',
		},
		{
			header: WEBP_LOSSLESS_HEADER.slice(0, -1),
			name: 'a truncated lossless',
		},
		{
			header: WEBP_EXTENDED_HEADER.slice(0, -1),
			name: 'a truncated extended',
		},
		{
			header: withByte(WEBP_LOSSY_HEADER, 23, 0x00),
			name: 'a lossy without the start code',
		},
		{
			header: withByte(WEBP_LOSSLESS_HEADER, 20, 0x00),
			name: 'a lossless without the signature',
		},
	])('falls back on $name WebP header', async ({ header }, { expect }) => {
		server.use(http.get(URL_PATTERN, () => HttpResponse.arrayBuffer(header.buffer)));

		const result = await getImageMetadata('https://example.com/image.webp');
		expect(result).toEqual({
			height: 640,
			mimeType: 'image/jpeg',
			width: 640,
		});
	});

	it('falls back to 640x640 JPEG on unknown format', async ({ expect }) => {
		server.use(
			http.get(URL_PATTERN, () => HttpResponse.arrayBuffer(new ArrayBuffer(32))),
		);

		const result = await getImageMetadata('https://example.com/unknown.bin');
		expect(result).toEqual({
			height: 640,
			mimeType: 'image/jpeg',
			width: 640,
		});
	});

	it('falls back on a WebP chunk it does not read', async ({ expect }) => {
		server.use(
			http.get(URL_PATTERN, () => {
				const buffer = new ArrayBuffer(32);
				const view = new DataView(buffer);
				view.setUint32(0, 0x52494646);
				view.setUint32(8, 0x57454250);
				// `ALPH`, a chunk that never comes first.
				view.setUint32(12, 0x414c5048);
				return HttpResponse.arrayBuffer(buffer);
			}),
		);

		const result = await getImageMetadata('https://example.com/alpha.webp');
		expect(result).toEqual({
			height: 640,
			mimeType: 'image/jpeg',
			width: 640,
		});
	});

	it('returns the fallback when the header is truncated', async ({ expect }) => {
		server.use(
			http.get(URL_PATTERN, () => {
				const buffer = new ArrayBuffer(8);
				new DataView(buffer).setUint32(0, 0x89504e47);
				return HttpResponse.arrayBuffer(buffer);
			}),
		);

		const result = await getImageMetadata('https://example.com/truncated.png');
		expect(result).toEqual({
			height: 640,
			mimeType: 'image/jpeg',
			width: 640,
		});
	});

	it('returns the fallback when fetch fails', async ({ expect }) => {
		server.use(http.get(URL_PATTERN, () => HttpResponse.error()));

		const result = await getImageMetadata('https://example.com/oops');
		expect(result).toEqual({
			height: 640,
			mimeType: 'image/jpeg',
			width: 640,
		});
	});

	it('returns the fallback when no response arrives within 5 seconds', async ({
		expect,
	}) => {
		// Stands in for the 5 seconds passing, which a fake clock cannot advance.
		const timeout = vi
			.spyOn(AbortSignal, 'timeout')
			.mockReturnValue(
				AbortSignal.abort(
					new DOMException('The operation timed out.', 'TimeoutError'),
				),
			);
		onTestFinished(() => {
			timeout.mockRestore();
		});
		server.use(
			http.get(URL_PATTERN, () => HttpResponse.arrayBuffer(pngFixture(300, 200))),
		);

		const result = await getImageMetadata('https://example.com/slow.png');
		expect(timeout).toHaveBeenCalledWith(5_000);
		expect(result).toEqual({
			height: 640,
			mimeType: 'image/jpeg',
			width: 640,
		});
	});

	it('returns the fallback when the response is not ok', async ({ expect }) => {
		server.use(
			http.get(URL_PATTERN, () =>
				HttpResponse.text('not found', {
					status: 404,
				}),
			),
		);

		const result = await getImageMetadata('https://example.com/404');
		expect(result).toEqual({
			height: 640,
			mimeType: 'image/jpeg',
			width: 640,
		});
	});
});
