import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import { type ParsedMatchListItem, parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from '~/db/schema';

interface ScrapeMatchListParams {
	endPage: number;
	startPage: number;
	type: 'upcoming' | 'results';
}

export class ScrapeMatchListWorkflow extends WorkflowEntrypoint<
	Env,
	ScrapeMatchListParams
> {
	async run(event: WorkflowEvent<ScrapeMatchListParams>, step: WorkflowStep) {
		const { endPage, startPage, type } = event.payload;

		const db = drizzle(this.env.DB, { schema });

		const allMatches = new Array<ParsedMatchListItem>();
		for (let page = startPage; page <= endPage; page++) {
			const matches = await step.do(`fetch-and-parse-page-${page}`, async () => {
				const response =
					type === 'results'
						? await client.matches.results.$get({
								query: {
									page: String(page),
								},
							})
						: await client.matches.$get({
								query: {
									page: String(page),
								},
							});

				if (!response.ok) throw new Error(response.statusText);

				const html = await response.text();
				const result = parseMatchList(html);
				if (result.isErr()) throw new Error(result.error.message);

				return result.value;
			});

			allMatches.push(...matches);
		}

		await step.do('upsert-matches', async () => {
			for (const match of allMatches) {
				await db
					.insert(schema.matches)
					.values({
						id: match.id,
						scheduledAt: match.scheduledAt,
						scoreTeam1: match.scoreTeam1,
						scoreTeam2: match.scoreTeam2,
						status: match.status,
						updatedAt: new Date(),
						url: match.url,
					})
					.onConflictDoUpdate({
						set: {
							scoreTeam1: match.scoreTeam1,
							scoreTeam2: match.scoreTeam2,
							status: match.status,
							updatedAt: new Date(),
						},
						target: schema.matches.id,
					});
			}
		});

		console.log(`ScrapeMatchList complete: ${allMatches.length} matches upserted`);
	}
}
