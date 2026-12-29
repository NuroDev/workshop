/**
 * Reads the Content-Security-Policy of a page. Astro sends it as a header with a rendered
 * page, and writes it into the HTML of a static one.
 */
export function readPolicy(headers: Pick<Headers, 'get'>, html: string): string {
	const meta = /<meta http-equiv="content-security-policy" content="(?<policy>[^"]+)"/u;
	return (
		headers.get('Content-Security-Policy') ?? String(meta.exec(html)?.groups?.policy)
	);
}

/**
 * Lists what a directive of a policy allows, such as `'self'`.
 */
export function listSources(policy: string, directive: string): Array<string> {
	const directives = policy.split(';').map((part) => part.trim().split(/\s+/u));
	return directives.find(([name]) => name === directive)?.slice(1) ?? [];
}
