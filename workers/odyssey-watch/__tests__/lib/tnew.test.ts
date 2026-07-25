import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { fetchPerformances, parseListing } from '../../src/lib/tnew';
import { buildListingHtml, CHALLENGE_HTML, PERFORMANCES } from '../fixtures/listing';
import { server } from '../mocks/server';

const LISTING_PATH =
	'https://whatson.bfi.org.uk/imax/Online/article/odyssey-the-film-imax-70mm-2026';

describe('parseListing', () => {
	it('reads every performance out of the embedded feed', () => {
		const result = parseListing(buildListingHtml());

		expect(result.isOk()).toBe(true);
		expect(result.unwrap()).toHaveLength(PERFORMANCES.length);
	});

	it('maps the fields a notification needs', () => {
		const [first] = parseListing(buildListingHtml()).unwrap();

		expect(first).toStrictEqual({
			availabilityStatus: 'S',
			availableSeats: 0,
			bookingUrl:
				'https://whatson.bfi.org.uk/imax/Online/default.asp?doWork::WScontent::loadArticle=Load&BOparam::WScontent::loadArticle::article_id=A0A2A7B6-689F-40DA-A1E4-22F7A5B3E99A&BOparam::WScontent::loadArticle::context_id=27898718-E9F3-4281-A8C6-BBF75B30A79A',
			id: '27898718-E9F3-4281-A8C6-BBF75B30A79A',
			startDate: 'Saturday 25 July 2026 15:15',
			title: 'The Odyssey',
		});
	});

	it('preserves the seat count for each availability code', () => {
		const performances = parseListing(buildListingHtml()).unwrap();

		expect(
			performances.map((performance) => [
				performance.availabilityStatus,
				performance.availableSeats,
			]),
		).toStrictEqual([
			['S', 0],
			['U', -1],
			['S', 0],
			['L', 84],
			['G', 288],
		]);
	});

	it('reads fields by name rather than by column position', () => {
		// Prepending a column shifts every index; a positional parser would report
		// the wrong seat counts here.
		const shifted = buildListingHtml()
			.replace('searchNames : [ "id"', 'searchNames : [ "brand_new_column", "id"')
			.replaceAll('    [ "', '    [ "injected", "');

		expect(
			parseListing(shifted)
				.unwrap()
				.map((p) => p.availableSeats),
		).toStrictEqual([0, -1, 0, 84, 288]);
	});

	it('ignores brackets inside string values', () => {
		// `keywords` is not a field the schema keeps, so this only exercises the
		// scanner. The brackets are deliberately unbalanced: a scanner that counted
		// depth without skipping string literals would terminate the array early
		// and hand `JSON.parse` a truncated literal.
		const withBrackets = buildListingHtml().replace(
			/"IMAX 70mm \[70mm print\]"/g,
			'"IMAX 70mm ]] [[ print"',
		);

		expect(withBrackets).toContain(']] [[');
		expect(parseListing(withBrackets).unwrap()).toHaveLength(PERFORMANCES.length);
	});

	it('stops at the end of the results array, not the end of the context', () => {
		const html = buildListingHtml();

		// Everything after `searchResults` is still there to be run past.
		expect(html).toContain('searchCalendarFilters');
		expect(parseListing(html).unwrap()).toHaveLength(PERFORMANCES.length);
	});

	it('picks searchNames over the searchHeaders array that precedes it', () => {
		const [first] = parseListing(buildListingHtml()).unwrap();

		// `searchHeaders` starts "Id", "Object Type", … — reading it as the header
		// row would put the wrong values on every field.
		expect(first!.title).toBe('The Odyssey');
	});

	it('tolerates a trailing comma in the results literal', () => {
		const withTrailingComma = buildListingHtml().replace(/\]\n  \],/, ']\n  ,],');

		expect(parseListing(withTrailingComma).isOk()).toBe(true);
	});

	it('reports a Cloudflare challenge distinctly from a parse failure', () => {
		const result = parseListing(CHALLENGE_HTML);

		expect(result.isErr()).toBe(true);
		expect(
			result.match({ err: (error) => error.message, ok: () => 'unexpected Ok' }),
		).toMatch(/Cloudflare challenge/);
	});

	it('errors when the page carries no feed at all', () => {
		const result = parseListing('<html><body>Nothing here</body></html>');

		expect(result.isErr()).toBe(true);
		expect(
			result.match({ err: (error) => error.message, ok: () => 'unexpected Ok' }),
		).toMatch(/no embedded performance feed/);
	});

	it.each(['', ' ', 'lots'])(
		'rejects a non-numeric seat count (%j) instead of reading it as sold out',
		(value) => {
			// `z.coerce.number()` would turn '' and whitespace into 0, silently
			// reporting the screening as sold out.
			const corrupted = buildListingHtml().replace('"84"', JSON.stringify(value));
			const result = parseListing(corrupted);

			expect(result.isErr()).toBe(true);
			expect(
				result.match({
					err: (error) => error.message,
					ok: () => 'unexpected Ok',
				}),
			).toMatch(/unexpected performance shape/);
		},
	);

	it('leaves a comma inside a string value alone', () => {
		// A value ending in `, ]` is what a blanket `/,(\s*])/g` trailing-comma
		// strip would reach into. The result would still be valid JSON, so this
		// asserts on the round-tripped value: checking only that parsing succeeded
		// would pass either way, which is exactly what makes the corruption silent.
		const withCommaBracket = buildListingHtml().replaceAll(
			'"The Odyssey"',
			'"The Odyssey, ]"',
		);

		expect(parseListing(withCommaBracket).unwrap()[0]!.title).toBe('The Odyssey, ]');
	});

	it('errors when a row is missing a field it needs', () => {
		const withoutSeats = buildListingHtml().replace(
			'"availability_num"',
			'"removed"',
		);
		const result = parseListing(withoutSeats);

		expect(result.isErr()).toBe(true);
		expect(
			result.match({ err: (error) => error.message, ok: () => 'unexpected Ok' }),
		).toMatch(/unexpected performance shape/);
	});
});

describe('fetchPerformances', () => {
	it('requests the whole run in one oversized page', async () => {
		let requested: URL | undefined;
		server.use(
			http.get(LISTING_PATH, ({ request }) => {
				requested = new URL(request.url);
				return HttpResponse.text(buildListingHtml());
			}),
		);

		const result = await fetchPerformances();

		expect(result.isOk()).toBe(true);
		expect(
			requested?.searchParams.get('BOset::WScontent::SearchResultsInfo::page_size'),
		).toBe('200');
		expect(
			requested?.searchParams.get(
				'BOset::WScontent::SearchResultsInfo::current_page',
			),
		).toBe('1');
	});

	it('reports an upstream error status with the status in the message', async () => {
		server.use(http.get(LISTING_PATH, () => new HttpResponse(null, { status: 503 })));

		const result = await fetchPerformances();

		expect(result.isErr()).toBe(true);
		expect(
			result.match({ err: (error) => error.message, ok: () => 'unexpected Ok' }),
		).toMatch(/BFI listing fetch failed: HTTP 503/);
	});

	// A real Cloudflare challenge is *not* a 200 — a managed challenge is served
	// with 403 and a JS challenge with 503. `safeFetch`'s default `acceptStatus`
	// would reject those before the body was read, so the interstitial would never
	// reach `isChallengePage` and the operator would get a generic HTTP error
	// instead of the message the README tells them to look for.
	it.each([
		['a managed challenge (403)', 403],
		['a JS challenge (503)', 503],
		['a challenge served with a 200', 200],
	])('surfaces %s', async (_label, status) => {
		server.use(
			http.get(LISTING_PATH, () => HttpResponse.text(CHALLENGE_HTML, { status })),
		);

		const result = await fetchPerformances();

		expect(result.isErr()).toBe(true);
		expect(
			result.match({ err: (error) => error.message, ok: () => 'unexpected Ok' }),
		).toMatch(/Cloudflare challenge/);
	});
});
