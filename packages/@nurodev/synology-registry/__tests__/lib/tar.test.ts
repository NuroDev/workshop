import { describe, it } from 'vite-plus/test';

import {
	encodeTarEnd,
	encodeTarFile,
	encodeTarHeader,
	getTarPadding,
} from '#/lib/tar.ts';

const DECODER = new TextDecoder();
const ENCODER = new TextEncoder();

function readOctal(block: Uint8Array, offset: number, length: number): number {
	return Number.parseInt(DECODER.decode(block.subarray(offset, offset + length)), 8);
}

function readString(block: Uint8Array, offset: number, length: number): string {
	return DECODER.decode(block.subarray(offset, offset + length)).replace(/\0.*$/su, '');
}

function readHeader(block: Uint8Array): Record<string, number | string> {
	return {
		checksum: readOctal(block, 148, 7),
		gid: readOctal(block, 116, 8),
		gname: readString(block, 297, 32),
		magic: readString(block, 257, 6),
		mode: readOctal(block, 100, 8),
		mtime: readOctal(block, 136, 12),
		name: readString(block, 0, 100),
		size: readOctal(block, 124, 12),
		type: String.fromCodePoint(block[156] ?? 0),
		uid: readOctal(block, 108, 8),
		uname: readString(block, 265, 32),
		version: readString(block, 263, 2),
	};
}

function sumHeader(block: Uint8Array): number {
	return block.reduce(
		(sum, byte, index) => sum + (index >= 148 && index < 156 ? 0x20 : byte),
		0,
	);
}

describe('encodeTarHeader', () => {
	it.for([
		{
			name: 'a file',
			size: 1_234,
			type: 'file' as const,
			typeFlag: '0',
		},
		{
			name: 'a directory',
			size: 0,
			type: 'directory' as const,
			typeFlag: '5',
		},
	])(
		'encodes $name as a `ustar` block owned by root',
		({ size, type, typeFlag }, { expect }) => {
			const block = encodeTarHeader({
				mode: 0o755,
				mtime: 1_765_000_000,
				name: 'scripts/',
				size,
				type,
			});

			expect(block.length).toBe(512);
			expect(readHeader(block)).toEqual({
				checksum: sumHeader(block),
				gid: 0,
				gname: 'root',
				magic: 'ustar',
				mode: 0o755,
				mtime: 1_765_000_000,
				name: 'scripts/',
				size,
				type: typeFlag,
				uid: 0,
				uname: 'root',
				version: '00',
			});
		},
	);
});

describe('encodeTarFile', () => {
	it('puts the data after its header, padded to a whole block', ({ expect }) => {
		const data = ENCODER.encode('hello');

		const entry = encodeTarFile(
			{
				mode: 0o644,
				mtime: 0,
				name: 'INFO',
			},
			data,
		);

		expect(entry.length).toBe(1_024);
		expect(readHeader(entry.subarray(0, 512))).toMatchObject({
			name: 'INFO',
			size: 5,
			type: '0',
		});
		expect(entry.subarray(512, 517)).toEqual(data);
		expect(entry.subarray(517).every((byte) => byte === 0)).toBe(true);
	});
});

describe('getTarPadding', () => {
	it.for([
		{
			padding: 0,
			size: 0,
		},
		{
			padding: 511,
			size: 1,
		},
		{
			padding: 0,
			size: 512,
		},
		{
			padding: 511,
			size: 513,
		},
	])('pads $size bytes with $padding', ({ padding, size }, { expect }) => {
		expect(getTarPadding(size)).toBe(padding);
	});
});

describe('encodeTarEnd', () => {
	it.for([
		{
			length: 10_240,
			size: 0,
		},
		{
			length: 1_024,
			size: 9_216,
		},
		{
			length: 10_752,
			size: 9_728,
		},
	])(
		'ends an archive of $size bytes with $length zero bytes',
		({ length, size }, { expect }) => {
			const end = encodeTarEnd(size);

			expect(end.length).toBe(length);
			expect((size + end.length) % 10_240).toBe(0);
			expect(end.every((byte) => byte === 0)).toBe(true);
		},
	);
});
