/**
 * Historical data backfill script.
 *
 * Iterates through /matches/results pages, fetches detail pages for each
 * match, and writes data to the remote D1 database via HTTP.
 *
 * Usage:
 *   bun run backfill
 *
 * Progress is tracked in a local JSON file so the script can be resumed.
 */

import { exists } from 'node:fs/promises';
import { parseMatchDetail, parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';

const DELAY_BETWEEN_DETAILS_MS = 3_000;
const DELAY_BETWEEN_PAGES_MS = 2_500;
const MAX_RESULTS_PAGES = 50;
const PROGRESS_FILE = './scripts/.backfill-progress.json';

interface Progress {
	lastPage: number;
	processedMatchIds: Array<number>;
}

const PROGRESS = {
	load: async (): Promise<Progress> => {
		const fileExists = await exists(PROGRESS_FILE);
		if (fileExists) {
			return (await Bun.file(PROGRESS_FILE).json()) as Progress;
		}

		return {
			lastPage: 0,
			processedMatchIds: [],
		};
	},
	save: async (progress: Progress): Promise<void> => {
		await Bun.write(PROGRESS_FILE, JSON.stringify(progress, null, '\t'));
	},
};

async function main(): Promise<void> {
	const progress = await PROGRESS.load();
	const startPage = progress.lastPage + 1;
	const processedSet = new Set(progress.processedMatchIds);

	console.log(
		`Starting backfill from page ${startPage} (${processedSet.size} matches already processed)`,
	);

	for (let page = startPage; page <= MAX_RESULTS_PAGES; page++) {
		console.log(`\nFetching results page ${page}...`);

		const pageResult = await client.matches.results.$get({
			query: {
				page: String(page),
			},
		});
		if (!pageResult.ok) {
			console.error(`Failed to fetch page ${page}: ${pageResult.statusText}`);
			break;
		}
		const pageResultHtml = await pageResult.text();

		const matches = parseMatchList(pageResultHtml);
		if (matches.isErr()) {
			console.error(`Failed to parse page ${page}: ${matches.error.message}`);
			break;
		}

		const items = matches.value;
		console.log(`Found ${items.length} matches on page ${page}`);

		if (items.length === 0) {
			console.log('No more matches found, stopping.');
			break;
		}

		for (const match of items) {
			if (processedSet.has(match.id)) {
				console.log(`  Skipping match ${match.id} (already processed)`);
				continue;
			}

			console.log(
				`  Fetching detail for match ${match.id} (${match.team1Name} vs ${match.team2Name})...`,
			);

			const detailResult = await client[':id'][':slug'].$get({
				param: {
					id: String(match.id),
					slug: match.slug,
				},
			});
			if (!detailResult.ok) {
				console.error(`    Failed to fetch detail: ${detailResult.statusText}`);
				await Bun.sleep(DELAY_BETWEEN_DETAILS_MS);
				continue;
			}
			const detailResultHtml = await detailResult.text();

			const detail = parseMatchDetail(detailResultHtml, match.id);
			if (detail.isErr()) {
				console.error(`    Failed to parse detail: ${detail.error.message}`);
			} else {
				const d = detail.value;
				console.log(
					`    Parsed: ${d.team1.name} ${d.scoreTeam1 ?? '?'}-${d.scoreTeam2 ?? '?'} ${d.team2.name} (${d.maps.length} maps)`,
				);

				// TODO: Write to remote D1 via HTTP when d1-http driver is configured
				// For now, just log the parsed data
			}

			processedSet.add(match.id);
			progress.processedMatchIds = [...processedSet];
			await PROGRESS.save(progress);

			await Bun.sleep(DELAY_BETWEEN_DETAILS_MS);
		}

		progress.lastPage = page;
		await PROGRESS.save(progress);

		await Bun.sleep(DELAY_BETWEEN_PAGES_MS);
	}

	console.log(`\nBackfill complete. Processed ${processedSet.size} total matches.`);
}

main().catch(console.error);
