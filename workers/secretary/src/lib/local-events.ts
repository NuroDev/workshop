import { z } from 'zod';

export const EVENT_LOCATION = 'Stotfold, Bedfordshire';
export const SEEN_EVENTS_KEY = 'seen-local-event-ids';

const SEARCH_DAYS = 14;
const SEARCH_MODEL = 'alibaba/qwen3.5-397b-a17b';

const LocalEventSchema = z
	.object({
		date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
		description: z.string().min(1).max(350),
		location: z.string().min(1).max(150),
		price: z.string().min(1).max(80).nullable(),
		time: z.string().min(1).max(40).nullable(),
		title: z.string().min(1).max(150),
		url: z.string().url(),
	})
	.strict();

const LocalEventsSchema = z.array(LocalEventSchema).max(10);

const AiSearchResponseSchema = z
	.object({
		choices: z
			.array(
				z
					.object({
						message: z.object({ content: z.string() }).passthrough(),
					})
					.passthrough(),
			)
			.min(1),
	})
	.passthrough();

export type LocalEvent = z.infer<typeof LocalEventSchema>;

function toDateString(date: Date): string {
	return date.toISOString().slice(0, 10);
}

function getSearchWindow(now: Date): { end: string; start: string } {
	const end = new Date(now);
	end.setUTCDate(end.getUTCDate() + SEARCH_DAYS);

	return {
		end: toDateString(end),
		start: toDateString(now),
	};
}

function buildSearchPrompt(now: Date): string {
	const window = getSearchWindow(now);

	return `Search the web broadly for public activities and events near ${EVENT_LOCATION} from ${window.start} through ${window.end}, inclusive.

Include nearby Bedfordshire and Hertfordshire towns that are a reasonable short journey from Stotfold. Look for community events, live music, theatre, comedy, markets, exhibitions, workshops, talks, outdoor activities, food events, festivals, and unusual one-off activities. Prefer primary organiser, venue, council, library, museum, or ticketing pages.

Only include events whose date, location, and source URL you verified. Exclude events outside the date window, events without a concrete date, regular venue listings with no specific occurrence, and online-only events. Return at most 10 worthwhile results, ordered by date.

Return only a JSON array. Each item must have exactly these fields:
{"date":"YYYY-MM-DD","description":"brief factual summary","location":"venue and town","price":"price or Free, otherwise null","time":"published time, otherwise null","title":"event title","url":"verified source URL"}

Return [] when nothing reliable is found.`;
}

function parseSearchResponse(response: unknown): Array<LocalEvent> {
	const parsed = AiSearchResponseSchema.parse(response);
	const text = parsed.choices[0]?.message.content ?? '';
	const start = text.indexOf('[');
	const end = text.lastIndexOf(']');
	if (start === -1 || end < start) {
		throw new Error('Local event search returned no JSON array');
	}

	return LocalEventsSchema.parse(JSON.parse(text.slice(start, end + 1)));
}

function canonicalizeUrl(value: string): string {
	const url = new URL(value);
	url.hash = '';

	for (const key of [...url.searchParams.keys()]) {
		if (key.startsWith('utm_') || ['fbclid', 'gclid'].includes(key)) {
			url.searchParams.delete(key);
		}
	}
	url.searchParams.sort();

	return url.toString();
}

/**
 * Builds the stable notify-once id for one dated event occurrence.
 *
 * @param event - Validated event returned by local search.
 *
 * @returns The occurrence date plus canonical source URL.
 */
export function getLocalEventId(event: LocalEvent): string {
	return `${event.date}:${canonicalizeUrl(event.url)}`;
}

/**
 * Searches for verified local events through Alibaba's native web search on
 * Cloudflare AI Gateway.
 *
 * @param ai - The Worker's AI binding.
 * @param now - The start of the 14-day search window.
 *
 * @returns Validated, date-bounded, deduplicated local events.
 */
export async function findLocalEvents(
	ai: Ai,
	now = new Date(),
): Promise<Array<LocalEvent>> {
	let response: Record<string, unknown>;
	try {
		response = await ai.run(
			SEARCH_MODEL,
			{
				enable_search: true,
				max_tokens: 4096,
				messages: [{ content: buildSearchPrompt(now), role: 'user' }],
			},
			{
				gateway: {
					id: 'default',
					skipCache: true,
				},
			},
		);
	} catch (cause) {
		throw new Error('Local event web search failed', { cause });
	}

	const window = getSearchWindow(now);
	const unique = new Map<string, LocalEvent>();
	for (const event of parseSearchResponse(response)) {
		if (event.date < window.start || event.date > window.end) continue;

		const eventId = getLocalEventId(event);
		if (!unique.has(eventId)) unique.set(eventId, event);
	}

	return [...unique.values()].sort((a, b) =>
		`${a.date}:${a.time ?? ''}:${a.title}`.localeCompare(
			`${b.date}:${b.time ?? ''}:${b.title}`,
		),
	);
}
