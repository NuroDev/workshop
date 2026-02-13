import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import * as schema from '@valor/database/schema';
import { parseNewsList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { drizzle } from 'drizzle-orm/d1';
import type { Env } from '~/types';

interface ScrapeNewsParams {
	endPage: number;
	startPage: number;
}

export class ScrapeNewsWorkflow extends WorkflowEntrypoint<Env, ScrapeNewsParams> {
	async run(event: WorkflowEvent<ScrapeNewsParams>, step: WorkflowStep) {
		const { endPage, startPage } = event.payload;

		for (let page = startPage; page <= endPage; page++) {
			const html = await step.do(`fetch-news-page-${page}`, async () => {
				const response = await client.news.$get({
					query: { page: String(page) },
				});
				if (!response.ok)
					throw new Error(
						`Failed to fetch news page ${page}: ${response.status}`,
					);
				return response.text();
			});

			const articles = await step.do(`parse-news-page-${page}`, async () => {
				const result = parseNewsList(html);
				if (result.isErr()) throw new Error(result.error.message);
				return result.value;
			});

			await step.do(`upsert-news-page-${page}`, async () => {
				const db = drizzle(this.env.DB, { schema });

				for (const article of articles) {
					await db
						.insert(schema.articles)
						.values({
							id: article.id,
							publishedAt: article.publishedAt,
							region: article.region,
							title: article.title,
							updatedAt: new Date(),
							url: article.url,
						})
						.onConflictDoUpdate({
							set: {
								publishedAt: article.publishedAt,
								region: article.region,
								title: article.title,
								updatedAt: new Date(),
							},
							target: schema.articles.id,
						});
				}
			});

			if (page < endPage) {
				await step.sleep('rate-limit', '1 second');
			}
		}
	}
}
