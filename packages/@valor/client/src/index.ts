import { Result } from 'better-result';

const BASE_URL = 'https://www.vlr.gg';

const DEFAULT_HEADERS = {
	Accept: 'text/html,application/xhtml+xml',
	'Accept-Language': 'en-US,en;q=0.9',
	'User-Agent': 'Mozilla/5.0 (compatible; Valor API/1.0; +https://github.com/valor-gg)',
} satisfies HeadersInit;

export interface ClientOptions {
	baseUrl?: string;
	fetch?: typeof globalThis.fetch;
	headers?: HeadersInit;
}

export class Client {
	private readonly baseUrl: string;
	private readonly fetchFn: typeof globalThis.fetch;
	private readonly headers: HeadersInit;

	constructor(options: ClientOptions = {}) {
		this.baseUrl = options.baseUrl ?? BASE_URL;
		this.fetchFn = options.fetch ?? globalThis.fetch;
		this.headers = { ...DEFAULT_HEADERS, ...options.headers };
	}

	/** Fetch a VLR.gg page and return the HTML. */
	private async _fetch(path: string): Promise<Result<string, Error>> {
		const url = new URL(path, this.baseUrl).href;

		try {
			const response = await this.fetchFn(url, {
				headers: this.headers,
			});
			if (!response.ok)
				return Result.err(
					new Error(
						`HTTP ${response.status}: ${response.statusText} for ${url}`,
					),
				);

			const html = await response.text();
			return Result.ok(html);
		} catch (error) {
			return Result.err(
				error instanceof Error ? error : new Error(`Failed to fetch ${url}`),
			);
		}
	}

	/** Fetch the matches list page. */
	public getMatches(page = 1) {
		return this._fetch(`/matches?page=${page}`);
	}

	/** Fetch the match results page. */
	public getMatchResults(page = 1) {
		return this._fetch(`/matches/results?page=${page}`);
	}

	/** Fetch a match detail page. */
	public getMatchDetail(id: number, slug: string) {
		return this._fetch(`/${id}/${slug}`);
	}

	/** Fetch the events list page. */
	public getEvents(page = 1) {
		return this._fetch(`/events?page=${page}`);
	}

	/** Fetch the news list page. */
	public getNews(page = 1) {
		return this._fetch(`/news?page=${page}`);
	}
}
