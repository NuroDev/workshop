const BLOCK_SIZE = 512;

const GNU_TAR_RECORD_SIZE = BLOCK_SIZE * 20;

const ENCODER = new TextEncoder();

export interface TarHeader {
	mode: number;
	/**
	 * Seconds since the Unix epoch.
	 */
	mtime: number;
	/**
	 * At most 100 bytes. A directory ends in `/`.
	 */
	name: string;
	size: number;
	type: 'directory' | 'file';
}

const FIELDS = {
	gid: {
		length: 8,
		offset: 116,
	},
	gname: {
		length: 32,
		offset: 297,
	},
	magic: {
		length: 6,
		offset: 257,
	},
	mode: {
		length: 8,
		offset: 100,
	},
	mtime: {
		length: 12,
		offset: 136,
	},
	name: {
		length: 100,
		offset: 0,
	},
	size: {
		length: 12,
		offset: 124,
	},
	uid: {
		length: 8,
		offset: 108,
	},
	uname: {
		length: 32,
		offset: 265,
	},
	version: {
		length: 2,
		offset: 263,
	},
} as const;

const TYPE_FLAG_OFFSET = 156;
const CHECKSUM_OFFSET = 148;

type Field = (typeof FIELDS)[keyof typeof FIELDS];

function writeString(block: Uint8Array, field: Field, value: string): void {
	block.set(ENCODER.encode(value).subarray(0, field.length), field.offset);
}

function writeOctal(block: Uint8Array, field: Field, value: number): void {
	writeString(block, field, `${value.toString(8).padStart(field.length - 1, '0')}\0`);
}

/**
 * Counts the zero bytes that pad `size` bytes of data to a whole block.
 */
export function getTarPadding(size: number): number {
	return (BLOCK_SIZE - (size % BLOCK_SIZE)) % BLOCK_SIZE;
}

/**
 * Encodes one header block.
 */
export function encodeTarHeader(header: TarHeader): Uint8Array<ArrayBuffer> {
	const block = new Uint8Array(BLOCK_SIZE);

	writeString(block, FIELDS.name, header.name);
	writeOctal(block, FIELDS.mode, header.mode);
	writeOctal(block, FIELDS.uid, 0);
	writeOctal(block, FIELDS.gid, 0);
	writeOctal(block, FIELDS.size, header.size);
	writeOctal(block, FIELDS.mtime, header.mtime);
	block[TYPE_FLAG_OFFSET] = header.type === 'directory' ? 0x35 : 0x30;
	writeString(block, FIELDS.magic, 'ustar');
	writeString(block, FIELDS.version, '00');
	writeString(block, FIELDS.uname, 'root');
	writeString(block, FIELDS.gname, 'root');

	// The checksum sums the block with its own field read as eight spaces.
	block.fill(0x20, CHECKSUM_OFFSET, TYPE_FLAG_OFFSET);
	const checksum = block.reduce((sum, byte) => sum + byte, 0);
	block.set(
		ENCODER.encode(`${checksum.toString(8).padStart(6, '0')}\0 `),
		CHECKSUM_OFFSET,
	);

	return block;
}

/**
 * Encodes a file with its header and padding.
 */
export function encodeTarFile(
	header: Omit<TarHeader, 'size' | 'type'>,
	data: Uint8Array,
): Uint8Array<ArrayBuffer> {
	const entry = new Uint8Array(BLOCK_SIZE + data.length + getTarPadding(data.length));
	entry.set(
		encodeTarHeader({
			...header,
			size: data.length,
			type: 'file',
		}),
	);
	entry.set(data, BLOCK_SIZE);
	return entry;
}

/**
 * Encodes the end of an archive that is `size` bytes so far: two empty blocks, then
 * padding to a whole record.
 */
export function encodeTarEnd(size: number): Uint8Array<ArrayBuffer> {
	const trailer = BLOCK_SIZE * 2;
	return new Uint8Array(
		trailer +
			((GNU_TAR_RECORD_SIZE - ((size + trailer) % GNU_TAR_RECORD_SIZE)) %
				GNU_TAR_RECORD_SIZE),
	);
}
