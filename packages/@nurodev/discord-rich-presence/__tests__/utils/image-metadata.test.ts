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

function webpVP8Fixture(width: number, height: number): ArrayBuffer {
	const buffer = new ArrayBuffer(32);
	const view = new DataView(buffer);
	view.setUint32(0, 0x52494646);
	view.setUint32(8, 0x57454250);
	view.setUint32(12, 0x56503820);
	const bits = ((height - 1) << 14) | (width - 1);
	view.setUint32(23, bits);
	return buffer;
}

function webpVP8LFixture(width: number, height: number): ArrayBuffer {
	const buffer = new ArrayBuffer(32);
	const view = new DataView(buffer);
	view.setUint32(0, 0x52494646);
	view.setUint32(8, 0x57454250);
	view.setUint32(12, 0x5650384c);
	const bits = ((height - 1) << 14) | (width - 1);
	view.setUint32(21, bits);
	return buffer;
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

	it('parses WebP VP8 dimensions', async ({ expect }) => {
		server.use(
			http.get(URL_PATTERN, () =>
				HttpResponse.arrayBuffer(webpVP8Fixture(1_024, 768)),
			),
		);

		const result = await getImageMetadata('https://example.com/image.webp');
		expect(result).toEqual({
			height: 768,
			mimeType: 'image/webp',
			width: 1_024,
		});
	});

	it('parses WebP VP8L dimensions', async ({ expect }) => {
		server.use(
			http.get(URL_PATTERN, () =>
				HttpResponse.arrayBuffer(webpVP8LFixture(1_024, 768)),
			),
		);

		const result = await getImageMetadata('https://example.com/image.webp');
		expect(result).toEqual({
			height: 768,
			mimeType: 'image/webp',
			width: 1_024,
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
				view.setUint32(12, 0x56503858);
				return HttpResponse.arrayBuffer(buffer);
			}),
		);

		const result = await getImageMetadata('https://example.com/extended.webp');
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
