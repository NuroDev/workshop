/**
 * Short prefixes applied to every generated model ID so that a bare string
 * like `acc_abc123` is self-describing about which table it belongs to.
 *
 * Better Auth models are consumed by its `generateId` hook; custom tables
 * reference their prefix directly when calling `nanoid()`.
 */
export const ID_PREFIXES = {
	account: 'acc',
	dataExport: 'de',
	passkey: 'pk',
	'rate-limit': 'rl',
	session: 'ses',
	twoFactor: 'tf',
	user: 'usr',
	verification: 'ver',
} as const;

export type IdPrefixKey = keyof typeof ID_PREFIXES;
