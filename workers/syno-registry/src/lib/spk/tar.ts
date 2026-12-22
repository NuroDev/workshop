/**
 * Writes POSIX ustar archives, the container format of a Synology `.spk`.
 *
 * Every field comes from the caller, owner and group are always root, and
 * nothing reads the clock, so the same entries always produce the same bytes.
 * That is what keeps a catalog's `md5` true for every later download.
 */

const BLOCK_SIZE = 512;

/** GNU tar and libarchive both write archives in 20-block records. */
const RECORD_SIZE = BLOCK_SIZE * 20;

const ENCODER = new TextEncoder();

export interface TarHeader {
	/** Unix permission bits, such as `0o755`. */
	mode: number;
	/** Modification time, in seconds since the Unix epoch. */
	mtime: number;
	/** Path inside the archive, at most 100 bytes. Directories end in `/`. */
	name: string;
	/** Byte length of the file's data. Always 0 for a directory. */
	size: number;
	type: 'directory' | 'file';
}

/** Where each ustar header field sits in its 512-byte block. */
const FIELDS = {
	gid: { length: 8, offset: 116 },
	gname: { length: 32, offset: 297 },
	magic: { length: 6, offset: 257 },
	mode: { length: 8, offset: 100 },
	mtime: { length: 12, offset: 136 },
	name: { length: 100, offset: 0 },
	size: { length: 12, offset: 124 },
	uid: { length: 8, offset: 108 },
	uname: { length: 32, offset: 265 },
	version: { length: 2, offset: 263 },
} as const;

type Field = (typeof FIELDS)[keyof typeof FIELDS];

function writeString(block: Uint8Array, field: Field, value: string): void {
	const bytes = ENCODER.encode(value);
	if (bytes.length > field.length) throw new RangeError(`Tar field too long: ${value}`);
	block.set(bytes, field.offset);
}

/** Writes `value` as zero-padded octal digits that fill the field but for a closing NUL. */
function writeOctal(block: Uint8Array, field: Field, value: number): void {
	writeString(block, field, `${value.toString(8).padStart(field.length - 1, '0')}\0`);
}

/** Bytes of zero padding that follow `size` bytes of data to fill a block. */
export function tarPadding(size: number): number {
	return (BLOCK_SIZE - (size % BLOCK_SIZE)) % BLOCK_SIZE;
}

/** Encodes one ustar header block. */
export function tarHeader(header: TarHeader): Uint8Array {
	const block = new Uint8Array(BLOCK_SIZE);

	writeString(block, FIELDS.name, header.name);
	writeOctal(block, FIELDS.mode, header.mode);
	writeOctal(block, FIELDS.uid, 0);
	writeOctal(block, FIELDS.gid, 0);
	writeOctal(block, FIELDS.size, header.size);
	writeOctal(block, FIELDS.mtime, header.mtime);
	block[156] = header.type === 'directory' ? 0x35 : 0x30;
	writeString(block, FIELDS.magic, 'ustar');
	writeString(block, FIELDS.version, '00');
	writeString(block, FIELDS.uname, 'root');
	writeString(block, FIELDS.gname, 'root');

	// The checksum is summed with its own field read as eight spaces.
	block.fill(0x20, 148, 156);
	const checksum = block.reduce((sum, byte) => sum + byte, 0);
	block.set(ENCODER.encode(`${checksum.toString(8).padStart(6, '0')}\0 `), 148);

	return block;
}

/** Encodes a header followed by its data and the padding that ends its last block. */
export function tarEntry(header: Omit<TarHeader, 'size'>, data: Uint8Array): Uint8Array {
	const entry = new Uint8Array(BLOCK_SIZE + data.length + tarPadding(data.length));
	entry.set(tarHeader({ ...header, size: data.length }), 0);
	entry.set(data, BLOCK_SIZE);
	return entry;
}

/**
 * The zero bytes that end an archive of `size` bytes so far: the two empty
 * blocks ustar requires, then padding out to a whole record.
 */
export function tarEnd(size: number): Uint8Array {
	const trailer = BLOCK_SIZE * 2;
	return new Uint8Array(
		trailer + ((RECORD_SIZE - ((size + trailer) % RECORD_SIZE)) % RECORD_SIZE),
	);
}

/** Joins byte arrays into one. */
export function concatBytes(parts: Array<Uint8Array>): Uint8Array {
	const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
	parts.reduce((offset, part) => {
		joined.set(part, offset);
		return offset + part.length;
	}, 0);
	return joined;
}
