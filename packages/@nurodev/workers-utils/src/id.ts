import { customAlphabet } from 'nanoid';

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

const OUTSIDE_ALPHABET = new RegExp(`[^${ALPHABET}]`, 'u');

const DEFAULT_LENGTH = 24;

interface IdConfig {
	/**
	 * The number of random characters after the prefix. Defaults to 24.
	 */
	len?: number;
	/**
	 * The text before the `_` separator, such as `usr`.
	 */
	prefix: string;
}

interface IdKind<P extends string> {
	generate: () => `${P}_${string}`;
	verify: (value: unknown) => value is `${P}_${string}`;
}

type IdFactory<C extends Record<string, IdConfig>> = {
	[K in keyof C]: IdKind<C[K]['prefix']>;
};

/**
 * Builds a prefixed ID generator and verifier for each kind in `config`. Each ID is its
 * kind's prefix, an `_`, then `len` random characters from an alphabet without `0`, `O`,
 * `I`, or `l`.
 *
 * ```ts
 * const ids = createIdFactory({
 * 	project: { prefix: 'prj' },
 * 	user: { len: 16, prefix: 'usr' },
 * });
 *
 * const id = ids.project.generate(); // 'prj_fKusuLcXQZij5x7URG98aP2z'
 * ids.project.verify(id); // true, and narrows `id` to `prj_${string}`
 * ids.user.verify(id); // false
 * ```
 *
 * @param config The prefix and length of each kind of ID
 * @returns A `generate` and `verify` pair for each kind
 */
export function createIdFactory<const C extends Record<string, IdConfig>>(
	config: C,
): IdFactory<C> {
	const kinds = Object.entries(config).map(
		([kind, { len = DEFAULT_LENGTH, prefix }]) =>
			[kind, createIdKind(prefix, len)] as const,
	);
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Each entry pairs a key of `C` with the kind built from its own prefix, which TypeScript cannot track through `Object.fromEntries`.
	return Object.fromEntries(kinds) as IdFactory<C>;
}

function createIdKind(prefix: string, len: number): IdKind<string> {
	const generateRandom = customAlphabet(ALPHABET, len);
	const head = `${prefix}_`;

	return {
		generate: () => `${prefix}_${generateRandom()}`,
		verify: (value): value is `${string}_${string}` =>
			typeof value === 'string' &&
			value.length === head.length + len &&
			value.startsWith(head) &&
			!OUTSIDE_ALPHABET.test(value.slice(head.length)),
	};
}
