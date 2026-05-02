/**
 * Short prefixes applied to every generated model ID so that a bare string
 * like `tkt_abc123` is self-describing about which table it belongs to.
 *
 * Better Auth models are consumed by its `generateId` hook (added in step 3);
 * pod-owned tables reference their prefix directly when calling `nanoid()`.
 */
export const ID_PREFIXES = {
	agent: 'agt',
	auditLog: 'aud',
	ticket: 'tkt',
	ticketComment: 'cmt',
} as const;

export type IdPrefixKey = keyof typeof ID_PREFIXES;
