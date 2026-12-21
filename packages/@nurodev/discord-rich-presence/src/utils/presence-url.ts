/**
 * Gets the WebSocket URL of one user's presence: the base URL with the user ID appended
 * as its last path segment, on `ws` for `http` and on `wss` for `https`.
 *
 * @param base An absolute `ws`, `wss`, `http` or `https` URL, or a path resolved against
 *   the page
 * @param userId The Discord user ID
 * @returns The URL to dial
 */
export function getPresenceUrl(base: string | URL, userId: string): string {
	const url = URL.canParse(base) ? new URL(base) : new URL(base, location.href);
	url.protocol = url.protocol.replace(/^http/u, 'ws');
	url.pathname = `${url.pathname.replace(/\/$/u, '')}/${userId}`;

	return url.href;
}
