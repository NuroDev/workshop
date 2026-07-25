/**
 * The field-name header row TNEW emits alongside every result set, verbatim from
 * the live BFI IMAX listing page (98 columns, the last one unnamed).
 *
 * Kept in full so the fixtures exercise the real column layout — the parser
 * looks fields up by name precisely so that this ordering is not load-bearing.
 */
const SEARCH_NAMES = [
	'id',
	'object_type',
	'type',
	'category',
	'name',
	'description',
	'short_description',
	'start_date',
	'start_date_time',
	'start_date_date',
	'start_date_month',
	'start_date_year',
	'end_date',
	'on_sale_date',
	'sales_status',
	'availability_status',
	'availability_num',
	'keywords',
	'additional_info',
	'group',
	'image1',
	'image2',
	'image1_alt_text',
	'image2_alt_text',
	'thumbnail',
	'app_image',
	'data1',
	'data2',
	'data3',
	'data4',
	'data5',
	'data6',
	'data7',
	'data8',
	'data9',
	'data10',
	'data11',
	'data12',
	'data13',
	'data14',
	'data15',
	'data16',
	'filter1',
	'filter2',
	'filter3',
	'filter4',
	'filter_parent1',
	'filter_child2',
	'filter_parent2',
	'filter_child1',
	'multifilter1',
	'multifilter2',
	'organization_short_description',
	'sales_type',
	'options',
	'street',
	'city',
	'state',
	'zip',
	'country',
	'longitude',
	'latitude',
	'venue_id',
	'venue_name',
	'venue_description',
	'venue_short_description',
	'venue_group',
	'venue_data1',
	'venue_data2',
	'venue_data3',
	'venue_data4',
	'venue_data5',
	'venue_data6',
	'venue_data7',
	'venue_data8',
	'venue_data9',
	'venue_data10',
	'venue_data11',
	'venue_data12',
	'venue_type',
	'series_name',
	'min_price',
	'max_price',
	'upsell_article_id',
	'addon_article_id',
	'email',
	'e_address1',
	'e_address2',
	'e_address3',
	'customer_id',
	'tracking_code',
	'twitter_search_term',
	'external_reference_code',
	'access',
	'organization_id',
	'meta_description',
	'next_gen_buy_flow',
	'',
];

export interface PerformanceFixture {
	/**
	 * TNEW's letter code: `G` good, `L` limited, `S` sold out, `U` unknown.
	 */
	availabilityStatus: string;
	id: string;
	seats: number;
	startDate: string;
}

/**
 * Screenings taken from a real run of the listing page: two sold out, one
 * erroring (`-1` seats), one limited and one with good availability.
 */
export const PERFORMANCES: Array<PerformanceFixture> = [
	{
		availabilityStatus: 'S',
		id: '27898718-E9F3-4281-A8C6-BBF75B30A79A',
		seats: 0,
		startDate: 'Saturday 25 July 2026 15:15',
	},
	{
		availabilityStatus: 'U',
		id: 'C1D0E9A4-4C11-4C55-9A0E-2B4D5F6A7B8C',
		seats: -1,
		startDate: 'Sunday 26 July 2026 08:30',
	},
	{
		availabilityStatus: 'S',
		id: '8A4A8044-FB0A-4C07-B8C6-1BF646E9A3D3',
		seats: 0,
		startDate: 'Sunday 26 July 2026 16:30',
	},
	{
		availabilityStatus: 'L',
		id: 'F6245ACB-B443-4988-B669-4E4D4F80509A',
		seats: 84,
		startDate: 'Monday 27 July 2026 12:30',
	},
	{
		availabilityStatus: 'G',
		id: 'AB12CD34-EF56-4789-9ABC-DEF012345678',
		seats: 288,
		startDate: 'Thursday 10 September 2026 13:45',
	},
];

function buildRow(performance: PerformanceFixture): string {
	const row = SEARCH_NAMES.map((name) => {
		switch (name) {
			case 'additional_info':
				return `default.asp?doWork::WScontent::loadArticle=Load&BOparam::WScontent::loadArticle::article_id=A0A2A7B6-689F-40DA-A1E4-22F7A5B3E99A&BOparam::WScontent::loadArticle::context_id=${performance.id}`;
			case 'availability_num':
				return String(performance.seats);
			case 'availability_status':
				return performance.availabilityStatus;
			case 'description':
			case 'short_description':
				return 'The Odyssey';
			case 'id':
				return performance.id;
			// Contains a bracket, so the array scanner has to respect string
			// literals to find the end of the results block.
			case 'keywords':
				return 'IMAX 70mm [70mm print]';
			case 'sales_status':
				return 'S';
			case 'start_date':
				return performance.startDate;
			case 'venue_name':
				return 'BFI IMAX';
			default:
				return '';
		}
	});

	// `multifilter1` / `multifilter2` come through as nested arrays upstream.
	const withNested = row.map((value, index) =>
		SEARCH_NAMES[index] === 'multifilter1'
			? '[]'
			: SEARCH_NAMES[index] === 'multifilter2'
				? '["1","2"]'
				: JSON.stringify(value),
	);

	return `    [ ${withNested.join(', ')} ]`;
}

/**
 * The `articleContext` properties that follow `searchResults` on the live page,
 * trimmed but structurally faithful. Two details here are load-bearing for the
 * parser and are the reason this tail is not omitted:
 *
 * - `searchCalendarFilters` holds **nested arrays and a trailing comma**, so a
 *   scanner that miscounted brackets would run past the results block into here.
 * - `no_results_message` contains `\'`, a JavaScript escape that is **not valid
 *   JSON**. It sits outside the arrays we parse, which is exactly why only the
 *   two arrays are extracted rather than the whole object.
 */
const CONTEXT_TAIL = `  searchFilters : [
    { name : "object_type_filter", label : "Type Filter", selectedValue : "", values : [  ]  }
  ],
  searchCalendarFilters : [
    { name : "calendar_days", label : "Calendar Days", values : [ ["2026-09-03T00:00:00.000", "1"],["2026-09-10T00:00:00.000", "1"] ]  },
  ],
  searchLabels: { sold_out_message: "Sold out!", on_sale_message: "On sale", unavailable_message: "Error", no_results_message: "We cannot find the film or event you\\'re looking for." },
  pagination: { current_page: "1", page_size: "200", total_pages: "1" },
  articleId: "A0A2A7B6-689F-40DA-A1E4-22F7A5B3E99A",
  sToken: "1,78985cc7,6a64eabe,B0337558-C8BD-43EE-B2E2-BD89F05A87F4,sP2uj63lmXerp4wLbnfXEydeWGw="`;

/**
 * Builds a listing page whose inline `articleContext` mirrors the live page's
 * shape, wrapping the given performances.
 *
 * `searchHeaders` precedes `searchNames` as it does upstream, so the parser has
 * to pick the right one of the two.
 *
 * @param performances - The screenings the page should report.
 *
 * @returns The page source.
 */
export function buildListingHtml(
	performances: Array<PerformanceFixture> = PERFORMANCES,
): string {
	return `<!DOCTYPE HTML>
<html lang="en">
<head><title>Buy cinema tickets for The Odyssey | BFI IMAX</title></head>
<body>
<script type="text/javascript">
var articleContext = {  searchHeaders : [ "Id", "Object Type", "Type", "Category", "Name", "Description" ],
  searchNames : [ ${SEARCH_NAMES.map((name) => JSON.stringify(name)).join(', ')} ],
  searchResults : [
${performances.map(buildRow).join(',\n')}
  ],
${CONTEXT_TAIL}};

createSearchMapping(articleContext);
</script>
</body>
</html>`;
}

/**
 * Cloudflare's bot interstitial, which the ticketing paths return to any client
 * that cannot run the challenge script.
 */
export const CHALLENGE_HTML = `<!DOCTYPE html><html lang="en-US"><head><title>Just a moment...</title></head><body><script src="/cdn-cgi/challenge-platform/h/g/scripts/jsd/main.js"></script></body></html>`;
