import { safeFetch } from '@result/fetch';
import { Result } from 'better-result';
import { z } from 'zod';

/**
 * BFI IMAX runs on Tessitura's web sales front end (TNEW). Every ticketing page
 * lives under this prefix, and performance links in the feed are relative to it.
 */
const TNEW_BASE = 'https://whatson.bfi.org.uk/imax/Online/';

/**
 * Permalink of The Odyssey's BFI IMAX listing article.
 */
const ARTICLE_PERMALINK = 'odyssey-the-film-imax-70mm-2026';

/**
 * The listing widget paginates at 5 performances per page (29 pages for The
 * Odyssey's run). Both pagination values are honoured as query params, so
 * asking for one oversized page collapses the whole run into a single request.
 */
const PAGE_SIZE = 200;

/**
 * The human-facing listing page, for linking to from a notification.
 */
export const ARTICLE_URL = `${TNEW_BASE}article/${ARTICLE_PERMALINK}`;

const LISTING_URL =
	`${ARTICLE_URL}?BOset::WScontent::SearchResultsInfo::current_page=1` +
	`&BOset::WScontent::SearchResultsInfo::page_size=${PAGE_SIZE}`;

const USER_AGENT = 'odyssey-watch (Cloudflare Worker; +https://github.com/nurodev)';

/**
 * A performance row, keyed by the field names TNEW ships alongside the data.
 *
 * TNEW emits ~98 columns per row; only the ones a notification needs are
 * modelled and the rest are dropped. `availability_num` is the live seat count
 * (`-1` when the performance errored, `0` when sold out).
 */
const RawPerformanceSchema = z
	.object({
		additional_info: z.string(),
		// Not `z.coerce.number()`: `Number('')` and `Number(null)` are both `0`,
		// which would read as "sold out" instead of failing. TNEW always sends a
		// digit string, so anything else should be loud.
		availability_num: z
			.string()
			.regex(/^-?\d+$/, 'expected an integer seat count')
			.transform(Number),
		availability_status: z.string(),
		description: z.string(),
		id: z.string(),
		start_date: z.string(),
	})
	.transform((raw) => ({
		availabilityStatus: raw.availability_status,
		availableSeats: raw.availability_num,
		bookingUrl: new URL(raw.additional_info, TNEW_BASE).toString(),
		id: raw.id,
		startDate: raw.start_date,
		title: raw.description,
	}));

export type Performance = z.infer<typeof RawPerformanceSchema>;

/**
 * Locates a bracketed array literal assigned to `key` in an inline script and
 * returns its source text.
 *
 * Scans with a bracket depth counter rather than a regex because the values
 * themselves contain `[` and `]`, and skips over string literals so brackets
 * inside them do not shift the depth.
 *
 * @param html - The listing page source.
 * @param key - The property name to read (e.g. `searchResults`).
 *
 * @returns The array literal including its outer brackets, or `null` if absent.
 */
function extractArrayLiteral(html: string, key: string): string | null {
	const marker = html.match(new RegExp(`${key}\\s*:\\s*\\[`));
	if (!marker || marker.index === undefined) return null;

	const open = marker.index + marker[0].length - 1;
	let depth = 0;
	let inString = false;

	for (let index = open; index < html.length; index++) {
		const char = html[index];

		if (inString) {
			// Skip the escaped character outright so `\"` does not end the string.
			if (char === '\\') index++;
			else if (char === '"') inString = false;
			continue;
		}

		if (char === '"') inString = true;
		else if (char === '[') depth++;
		else if (char === ']') {
			depth--;
			if (depth === 0) return html.slice(open, index + 1);
		}
	}

	return null;
}

/**
 * Parses an array literal emitted by TNEW as JSON.
 *
 * The literal is generated JavaScript rather than strict JSON, so a trailing
 * comma before its closing bracket is stripped first. Only the comma before the
 * literal's own final `]` is touched: a blanket `/,(\s*])/g` would also reach
 * inside string values, and since `JSON.parse` would still succeed that would
 * corrupt a cell silently — the opposite of how the rest of this parser fails.
 */
function parseArrayLiteral(literal: string): Result<Array<unknown>, Error> {
	return Result.try({
		catch: (cause) =>
			new Error(`malformed TNEW array literal: ${String(cause)}`, { cause }),
		try: () => {
			// `extractArrayLiteral` guarantees the last character is the closing
			// bracket, and that it sits outside any string.
			const normalized = `${literal.slice(0, -1).replace(/,\s*$/, '')}]`;

			const parsed: unknown = JSON.parse(normalized);
			if (!Array.isArray(parsed)) throw new Error('literal is not an array');
			return parsed;
		},
	});
}

/**
 * The message the README and `plans/` tell an operator to look for on the first
 * deploy, so it must be the error produced by *every* challenge path.
 */
const CHALLENGE_MESSAGE =
	'blocked by a Cloudflare challenge — the listing needs a client that can run the challenge script';

/**
 * Whether a response body is Cloudflare's bot interstitial rather than the
 * listing.
 *
 * The BFI ticketing paths sit behind a managed challenge, so a client that
 * cannot run the challenge script gets this page instead of the data. Detecting
 * it explicitly turns a confusing parse failure into an actionable error.
 */
function isChallengePage(html: string): boolean {
	return (
		html.includes('/cdn-cgi/challenge-platform/') || html.includes('Just a moment...')
	);
}

/**
 * Extracts the performance feed embedded in a TNEW listing page.
 *
 * The page ships its search results as a parallel pair of inline arrays — a
 * `searchNames` header row and a `searchResults` matrix — which we zip into
 * records before validating. Reading fields by name means a column being added
 * or reordered upstream cannot silently shift the seat count.
 *
 * @param html - The listing page source.
 *
 * @returns `Ok` with every performance in the run, or `Err` describing why the
 *   page could not be read.
 */
export function parseListing(html: string): Result<Array<Performance>, Error> {
	if (isChallengePage(html)) return Result.err(new Error(CHALLENGE_MESSAGE));

	const namesLiteral = extractArrayLiteral(html, 'searchNames');
	const resultsLiteral = extractArrayLiteral(html, 'searchResults');
	if (!namesLiteral || !resultsLiteral)
		return Result.err(new Error('listing page has no embedded performance feed'));

	const names = parseArrayLiteral(namesLiteral);
	if (names.isErr()) return Result.err(names.error);

	const rows = parseArrayLiteral(resultsLiteral);
	if (rows.isErr()) return Result.err(rows.error);

	const performances = new Array<Performance>();
	for (const row of rows.value) {
		if (!Array.isArray(row)) continue;

		const record: Record<string, unknown> = {};
		for (const [index, name] of names.value.entries())
			if (typeof name === 'string' && name !== '') record[name] = row[index];

		const parsed = RawPerformanceSchema.safeParse(record);
		if (!parsed.success)
			return Result.err(
				new Error(`unexpected performance shape: ${parsed.error.message}`, {
					cause: parsed.error,
				}),
			);

		performances.push(parsed.data);
	}

	return Result.ok(performances);
}

/**
 * Fetches every performance of The Odyssey's BFI IMAX run, with live seat counts.
 *
 * Returns a {@link Result} so the caller (the workflow) can throw and let the
 * step retry.
 *
 * This is the seam to swap if the plain request stops getting through: point it
 * at a real browser (Cloudflare Browser Rendering) and hand the resulting HTML
 * to {@link parseListing} unchanged.
 *
 * @returns `Ok` with the run's performances, or `Err` describing the failure.
 */
export async function fetchPerformances(): Promise<Result<Array<Performance>, Error>> {
	// `acceptStatus` deliberately accepts everything. Cloudflare serves its
	// challenge with a non-2xx status (403 for a managed challenge), and the
	// default 2xx-only check would resolve to `HttpError` *without reading the
	// body* — so the interstitial would never reach `isChallengePage` and the
	// operator would never see the message the README tells them to look for.
	const result = await safeFetch(LISTING_URL, {
		acceptStatus: () => true,
		headers: {
			Accept: 'text/html',
			'User-Agent': USER_AGENT,
		},
	});
	if (result.isErr())
		return Result.err(
			new Error(`BFI listing fetch failed: ${result.error.message}`, {
				cause: result.error,
			}),
		);

	const response = result.value;

	const body = await Result.tryPromise({
		catch: (cause) =>
			new Error(`BFI listing body could not be read: ${String(cause)}`, { cause }),
		try: () => response.text(),
	});
	if (body.isErr()) return Result.err(body.error);

	// Challenge check comes before the status check: a challenge *is* a non-2xx
	// response, so testing the status first would bury it under a generic
	// HTTP error.
	if (isChallengePage(body.value)) return Result.err(new Error(CHALLENGE_MESSAGE));

	if (!response.ok)
		return Result.err(
			new Error(
				`BFI listing fetch failed: HTTP ${response.status} ${response.statusText}`,
			),
		);

	return parseListing(body.value);
}
