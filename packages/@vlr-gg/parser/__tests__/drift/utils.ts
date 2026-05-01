import { BASE_URL, DEFAULT_HEADERS } from '@vlr-gg/vlr-client/constants';
import { Result } from 'better-result';
import { parseHtml, querySelector, querySelectorAll } from '~/utils/dom';

import type { SelectorExpectation } from './selectors';

export interface SelectorFailure {
	reason: string;
	selector: string;
}

/**
 * Checks whether the network can reach VLR.gg by sending a HEAD request
 * with a 5-second timeout.
 *
 * @returns `true` if the request succeeds, `false` otherwise.
 */
export async function isOnline(): Promise<boolean> {
	try {
		const res = await fetch(BASE_URL, {
			headers: DEFAULT_HEADERS,
			method: 'HEAD',
			signal: AbortSignal.timeout(5_000),
		});
		return res.ok;
	} catch {
		return false;
	}
}

/**
 * Fetches full HTML from a VLR.gg page.
 *
 * @param urlPath - The path to fetch (e.g. `/matches/results`).
 *
 * @returns A {@link Result} containing the HTML string on success,
 *   or an {@link Error} if the request fails or returns a non-OK status.
 */
export async function fetchPage(urlPath: string): Promise<Result<string, Error>> {
	try {
		const res = await fetch(`${BASE_URL}${urlPath}`, {
			headers: DEFAULT_HEADERS,
			signal: AbortSignal.timeout(10_000),
		});

		if (!res.ok) {
			return Result.err(new Error(`Failed to fetch ${urlPath}: ${res.status}`));
		}

		return Result.ok(await res.text());
	} catch (error) {
		return Result.err(
			error instanceof Error
				? error
				: new Error(`Unknown error fetching ${urlPath}`),
		);
	}
}

/**
 * Validates that all selector expectations are met in the given HTML.
 * Uses the same DOM utilities (`parseHtml`, `querySelector`, `querySelectorAll`)
 * that the scraper parsers depend on.
 *
 * @param html - The raw HTML string to check.
 * @param expectations - The selector expectations to validate against.
 *
 * @returns An array of failures — empty means all checks passed.
 */
export function assertSelectorsPresent(
	html: string,
	expectations: Array<SelectorExpectation>,
): Array<SelectorFailure> {
	const doc = parseHtml(html);
	const failures: Array<SelectorFailure> = [];

	for (const exp of expectations) {
		const matches = querySelectorAll(doc, exp.selector);
		const minCount = exp.minCount ?? 1;

		if (matches.length < minCount) {
			failures.push({
				reason: `expected at least ${minCount} match(es), found ${matches.length}`,
				selector: exp.selector,
			});
			continue;
		}

		if (exp.children) {
			for (const childSelector of exp.children) {
				const hasChild = matches.some(
					(el) => querySelector(el, childSelector) !== null,
				);
				if (!hasChild) {
					failures.push({
						reason: `no matched element contains child "${childSelector}"`,
						selector: exp.selector,
					});
				}
			}
		}
	}

	return failures;
}
