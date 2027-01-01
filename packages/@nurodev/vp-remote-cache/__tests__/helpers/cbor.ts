export type CborValue =
	| Array<CborValue>
	| Uint8Array
	| string
	| { [name: string]: CborValue }
	| null;

interface Decoded {
	rest: Uint8Array;
	value: CborValue;
}

const LENGTH_SIZES: Partial<Record<number, number>> = {
	24: 1,
	25: 2,
	26: 4,
};

/**
 * Decodes the CBOR of a response. It shares no code with the Worker, and reads only
 * strings, arrays, maps, and `null`, all with a length.
 */
export function decodeCbor(bytes: Uint8Array): CborValue {
	const { rest, value } = decodeItem(bytes);
	if (rest.length > 0) throw new Error('Expected no bytes after the item');

	return value;
}

function decodeItem(bytes: Uint8Array): Decoded {
	const [first = 0] = bytes;
	if (first === 0xf6) {
		return {
			rest: bytes.subarray(1),
			value: null,
		};
	}

	const info = first & 31;
	const lengthSize = LENGTH_SIZES[info] ?? 0;
	const length =
		lengthSize === 0
			? info
			: bytes
					.subarray(1, 1 + lengthSize)
					.reduce((total, byte) => total * 256 + byte, 0);
	const rest = bytes.subarray(1 + lengthSize);
	switch (first >> 5) {
		case 2: {
			return {
				rest: rest.subarray(length),
				value: rest.slice(0, length),
			};
		}
		case 3: {
			return {
				rest: rest.subarray(length),
				value: new TextDecoder().decode(rest.subarray(0, length)),
			};
		}
		case 4: {
			return decodeItems(rest, length);
		}
		case 5: {
			const items = decodeItems(rest, length * 2);
			const value: Record<string, CborValue> = {};
			for (let index = 0; index < items.value.length; index += 2) {
				const name = items.value[index];
				if (typeof name !== 'string') throw new Error('Expected a name');

				value[name] = items.value[index + 1] ?? null;
			}
			return {
				rest: items.rest,
				value,
			};
		}
		default: {
			throw new Error(`Unexpected byte ${first}`);
		}
	}
}

function decodeItems(
	bytes: Uint8Array,
	count: number,
): Decoded & { value: Array<CborValue> } {
	const value: Array<CborValue> = [];
	let rest = bytes;
	while (value.length < count) {
		const item = decodeItem(rest);
		value.push(item.value);
		rest = item.rest;
	}

	return {
		rest,
		value,
	};
}
