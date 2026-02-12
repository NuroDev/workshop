import { Result } from 'better-result';

const BASE_URL = 'https://www.vlr.gg';

const DEFAULT_HEADERS: Record<string, string> = {
	Accept: 'text/html,application/xhtml+xml',
	'Accept-Language': 'en-US,en;q=0.9',
	'User-Agent': 'Mozilla/5.0 (compatible; Valor API/1.0; +https://github.com/valor-gg)',
};

export interface VlrClientOptions {
	baseUrl?: string;
	fetch?: typeof globalThis.fetch;
	headers?: Record<string, string>;
}

export class VlrClient {
	private readonly baseUrl: string;
	private readonly fetchFn: typeof globalThis.fetch;
	private readonly headers: Record<string, string>;

	constructor(options: VlrClientOptions = {}) {
		this.baseUrl = options.baseUrl ?? BASE_URL;
		this.fetchFn = options.fetch ?? globalThis.fetch;
		this.headers = { ...DEFAULT_HEADERS, ...options.headers };
	}

	/** Fetch a VLR.gg page and return the HTML. */
	async fetchPage(path: string): Promise<Result<string, Error>> {
		const url = `${this.baseUrl}${path}`;

		try {
			const response = await this.fetchFn(url, {
				headers: this.headers,
			});

			if (!response.ok) {
				return Result.err(
					new Error(
						`HTTP ${response.status}: ${response.statusText} for ${url}`,
					),
				);
			}

			const html = await response.text();
			return Result.ok(html);
		} catch (error) {
			return Result.err(
				error instanceof Error ? error : new Error(`Failed to fetch ${url}`),
			);
		}
	}

	/** Fetch the matches list page. */
	fetchMatches(page = 1) {
		return this.fetchPage(`/matches?page=${page}`);
	}

	/** Fetch the match results page. */
	fetchMatchResults(page = 1) {
		return this.fetchPage(`/matches/results?page=${page}`);
	}

	/** Fetch a match detail page. */
	fetchMatchDetail(id: number, slug: string) {
		return this.fetchPage(`/${id}/${slug}`);
	}

	/** Fetch the events list page. */
	fetchEvents(page = 1) {
		return this.fetchPage(`/events?page=${page}`);
	}

	/** Fetch the news list page. */
	fetchNews(page = 1) {
		return this.fetchPage(`/news?page=${page}`);
	}
}
