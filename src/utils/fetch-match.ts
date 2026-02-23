import { parseMatch } from '@valor/scraper';
import type { ParsedMatch } from '@valor/scraper/types';
import { client } from '@valor/vlr-client';

/**
 * Fetches and parses a match detail page from VLR.gg.
 *
 * Throws on fetch or parse failure (workflow step retries handle errors).
 *
 * @param matchId - The ID of the match to query
 * @param slug - The URL slug of the match to quer
 *
 * @returns A parsed match object
 */
export async function fetchMatchDetail(
	matchId: number,
	slug: string,
): Promise<ParsedMatch> {
	console.debug(`[fetchMatchDetail] Fetching match ${matchId} (${slug})`);

	const response = await client[':id'][':slug'].$get({
		param: {
			id: String(matchId),
			slug,
		},
	});
	const html = await response.text();
	console.debug(
		`[fetchMatchDetail] Received ${html.length} bytes for match ${matchId}`,
	);

	const result = parseMatch(html, matchId, slug);
	if (result.isErr()) throw result.error;

	return result.value;
}
