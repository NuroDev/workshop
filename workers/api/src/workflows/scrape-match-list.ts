import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import * as schema from '@valor/database/schema';
import { parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { drizzle } from 'drizzle-orm/d1';
import type { Env } from '~/types';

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

		for (let page = startPage; page <= endPage; page++) {
			const html = await step.do(`fetch-${type}-page-${page}`, async () => {
				const response =
					type === 'results'
						? await client.matches.results.$get({
								query: { page: String(page) },
							})
						: await client.matches.$get({
								query: { page: String(page) },
							});
				if (!response.ok)
					throw new Error(
						`Failed to fetch ${type} page ${page}: ${response.status}`,
					);
				return response.text();
			});

			const matches = await step.do(`parse-${type}-page-${page}`, async () => {
				const result = parseMatchList(html);
				if (result.isErr()) throw new Error(result.error.message);
				return result.value;
			});

			await step.do(`upsert-${type}-page-${page}`, async () => {
				const db = drizzle(this.env.DB, { schema });

				for (const match of matches) {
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
								scheduledAt: match.scheduledAt,
								scoreTeam1: match.scoreTeam1,
								scoreTeam2: match.scoreTeam2,
								status: match.status,
								updatedAt: new Date(),
							},
							target: schema.matches.id,
						});
				}
			});

			if (page < endPage) {
				await step.sleep('rate-limit', '1 second');
			}
		}
	}
}
