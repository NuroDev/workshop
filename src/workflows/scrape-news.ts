import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import { type ParsedNewsItem, parseNewsList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from '~/db/schema';

interface ScrapeNewsParams {
	endPage: number;
	startPage: number;
}

export class ScrapeNewsWorkflow extends WorkflowEntrypoint<Env, ScrapeNewsParams> {
	async run(event: WorkflowEvent<ScrapeNewsParams>, step: WorkflowStep) {
		const { endPage, startPage } = event.payload;

		const db = drizzle(this.env.DB, { schema });

		const allNews = new Array<ParsedNewsItem>();
		for (let page = startPage; page <= endPage; page++) {
			const newsItems = await step.do(`fetch-and-parse-page-${page}`, async () => {
				const response = await client.news.$get({
					query: {
						page: String(page),
					},
				});

				if (!response.ok) throw new Error(response.statusText);

				const html = await response.text();
				const result = parseNewsList(html);
				if (result.isErr()) throw new Error(result.error.message);

				return result.value;
			});

			allNews.push(...newsItems);
		}

		await step.do('upsert-news', async () => {
			for (const item of allNews) {
				await db
					.insert(schema.news)
					.values({
						id: item.id,
						publishedAt: item.publishedAt,
						region: item.region,
						title: item.title,
						updatedAt: new Date(),
						url: item.url,
					})
					.onConflictDoUpdate({
						set: {
							publishedAt: item.publishedAt,
							region: item.region,
							title: item.title,
							updatedAt: new Date(),
						},
						target: schema.news.id,
					});
			}
		});

		console.log(`ScrapeNews complete: ${allNews.length} news items upserted`);
	}
}
