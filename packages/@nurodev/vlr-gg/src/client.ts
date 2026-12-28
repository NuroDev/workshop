import { safeFetch } from '@nurodev/workers-utils/fetch';
import type {
	HttpError,
	NetworkError,
	ParseError,
	TimeoutError,
} from '@nurodev/workers-utils/fetch';
import type { Result } from 'better-result';

import { BASE_URL } from '#/constants.ts';
import type { MarkupError } from '#/errors.ts';
import { parseEvent } from '#/parsers/event.ts';
import { parseEvents } from '#/parsers/events.ts';
import { parseMatch } from '#/parsers/match.ts';
import { parseMatches } from '#/parsers/matches.ts';
import type { EventDetails, EventListItem, Match, MatchListItem } from '#/types.ts';

export { MarkupError } from '#/errors.ts';
export type * from '#/types.ts';

const REQUEST_TIMEOUT_MS = 15_000;

const REGION_CODES = {
	americas: '26',
	china: '24',
	emea: '27',
	pacific: '28',
} as const satisfies Record<string, `${number}`>;

const TIER_CODES = {
	challengers: '61',
	collegiate: '64',
	'game-changers': '63',
	offseason: '67',
	'tier-3': '62',
	vct: '60',
} as const satisfies Record<string, `${number}`>;

/**
 * A region that the site filters events by.
 */
export type EventRegion = keyof typeof REGION_CODES;

/**
 * A tier that the site filters events by. `vct` is the top one.
 */
export type EventTier = keyof typeof TIER_CODES;

/**
 * Every way that a {@link VlrClient} request can fail.
 */
export type VlrError = HttpError | MarkupError | NetworkError | ParseError | TimeoutError;

export interface VlrClientOptions {
	/**
	 * The `User-Agent` of each request. Name your app and a way to reach you, such as
	 * `my-app/1.0 (+https://example.com)`, so that the site can contact you before it
	 * blocks you.
	 */
	userAgent: string;
}

/**
 * Reads pages of [VLR.gg](https://www.vlr.gg), which has no public API. Each method makes
 * one request and returns the parsed page, or an `Err` when the request fails or the page
 * is not the expected one. It does not retry.
 *
 * ```ts
 * import { VlrClient } from '@nurodev/vlr-gg/client';
 *
 * const vlr = new VlrClient({ userAgent: 'my-app/1.0 (+https://example.com)' });
 *
 * const match = await vlr.getMatch(608883);
 * if (match.isOk()) {
 * 	console.info(match.value.team1.name, match.value.team1.score);
 * }
 * ```
 */
export class VlrClient {
	readonly #userAgent: string;

	constructor(options: VlrClientOptions) {
		this.#userAgent = options.userAgent;
	}

	/**
	 * Reads the page of an event.
	 */
	async getEvent(id: number): Promise<Result<EventDetails, VlrError>> {
		const html = await this.#fetchPage(`/event/${id}`);
		return html.andThen((page) => parseEvent(page, id));
	}

	/**
	 * Reads the page of a match.
	 */
	async getMatch(id: number): Promise<Result<Match, VlrError>> {
		const html = await this.#fetchPage(`/${id}`);
		return html.andThen((page) => parseMatch(page, id));
	}

	/**
	 * Lists events, completed ones too.
	 *
	 * @param filters The tier and the region to list. Without one, the list has all of
	 *   them
	 */
	async listEvents({
		region,
		tier,
	}: { region?: EventRegion; tier?: EventTier } = {}): Promise<
		Result<Array<EventListItem>, VlrError>
	> {
		const html = await this.#fetchPage('/events', {
			region: region && REGION_CODES[region],
			tier: tier && TIER_CODES[tier],
		});
		return html.andThen(parseEvents);
	}

	/**
	 * Lists the live and upcoming matches, the soonest first.
	 */
	async listMatches({ page }: { page?: number } = {}): Promise<
		Result<Array<MatchListItem>, VlrError>
	> {
		const html = await this.#fetchPage('/matches', {
			page: page?.toString(),
		});
		return html.andThen(parseMatches);
	}

	/**
	 * Lists the completed matches, the latest first.
	 */
	async listResults({ page }: { page?: number } = {}): Promise<
		Result<Array<MatchListItem>, VlrError>
	> {
		const html = await this.#fetchPage('/matches/results', {
			page: page?.toString(),
		});
		return html.andThen(parseMatches);
	}

	async #fetchPage(
		path: string,
		query: Record<string, string | undefined> = {},
	): Promise<Result<string, VlrError>> {
		const url = new URL(path, BASE_URL);
		for (const [name, value] of Object.entries(query)) {
			if (value !== undefined) url.searchParams.set(name, value);
		}

		return safeFetch(url, {
			as: 'text',
			headers: {
				Accept: 'text/html',
				'User-Agent': this.#userAgent,
			},
			timeout: REQUEST_TIMEOUT_MS,
		});
	}
}
