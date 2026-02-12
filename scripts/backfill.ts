/**
 * Historical data backfill script.
 *
 * Iterates through /matches/results pages, fetches detail pages for each
 * match, and writes data to the remote D1 database via HTTP.
 *
 * Usage:
 *   bun run scripts/backfill.ts
 *
 * Progress is tracked in a local JSON file so the script can be resumed.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseMatchDetail, parseMatchList, VlrClient } from '@valor/scraper';

const PROGRESS_FILE = './scripts/.backfill-progress.json';
const DELAY_BETWEEN_PAGES_MS = 2500;
const DELAY_BETWEEN_DETAILS_MS = 3000;
const MAX_RESULTS_PAGES = 50;

interface Progress {
	lastPage: number;
	processedMatchIds: Array<number>;
}

function loadProgress(): Progress {
	if (existsSync(PROGRESS_FILE)) {
		const raw = readFileSync(PROGRESS_FILE, 'utf-8');
		return JSON.parse(raw) as Progress;
	}
	return { lastPage: 0, processedMatchIds: [] };
}

function saveProgress(progress: Progress): void {
	writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, '\t'));
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
	const client = new VlrClient();
	const progress = loadProgress();
	const startPage = progress.lastPage + 1;
	const processedSet = new Set(progress.processedMatchIds);

	console.log(
		`Starting backfill from page ${startPage} (${processedSet.size} matches already processed)`,
	);

	for (let page = startPage; page <= MAX_RESULTS_PAGES; page++) {
		console.log(`\nFetching results page ${page}...`);

		const pageResult = await client.fetchMatchResults(page);
		if (pageResult.isErr()) {
			console.error(`Failed to fetch page ${page}: ${pageResult.error.message}`);
			break;
		}

		const matches = parseMatchList(pageResult.value);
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

			const detailResult = await client.fetchMatchDetail(match.id, match.slug);
			if (detailResult.isErr()) {
				console.error(
					`    Failed to fetch detail: ${detailResult.error.message}`,
				);
				await sleep(DELAY_BETWEEN_DETAILS_MS);
				continue;
			}

			const detail = parseMatchDetail(detailResult.value, match.id);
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
			saveProgress(progress);

			await sleep(DELAY_BETWEEN_DETAILS_MS);
		}

		progress.lastPage = page;
		saveProgress(progress);

		await sleep(DELAY_BETWEEN_PAGES_MS);
	}

	console.log(`\nBackfill complete. Processed ${processedSet.size} total matches.`);
}

main().catch(console.error);
