import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';

import { getDb, schema } from '~/db';
import { logger } from '~/logger';
import { parseNewsPage } from '~/parsers/news';
import { vlr } from '~/utils/client';
import { parseHtml } from '~/utils/dom';

export interface ScrapeNewsWorkflowPayload {
	/**
	 * The last page to scrape (inclusive).
	 */
	endPage: number;
	/**
	 * The first page to scrape (inclusive).
	 */
	startPage: number;
}

export class ScrapeNewsWorkflow extends WorkflowEntrypoint<
	Env,
	ScrapeNewsWorkflowPayload
> {
	async run({ payload }: WorkflowEvent<ScrapeNewsWorkflowPayload>, step: WorkflowStep) {
		const { startPage, endPage } = payload;
		const db = getDb(this.env.DB);

		logger.workflows.news.info(
			`Starting news scraper (pages ${startPage}-${endPage})`,
		);

		const start = Date.now();

		for (let pageNum = startPage; pageNum <= endPage; pageNum++) {
			const htmlText = await step.do(`fetch-news-page-${pageNum}-html`, () =>
				vlr.news
					.$get({
						query: {
							page: pageNum.toString(),
						},
					})
					.then((res) => res.text()),
			);

			const articles = await step.do(`parse-news-page-${pageNum}`, async () => {
				const html = parseHtml(htmlText);
				return await parseNewsPage(html);
			});

			await step.do(`upsert-news-page-${pageNum}-articles`, async () => {
				const BATCH_SIZE = 50;
				for (let i = 0; i < articles.length; i += BATCH_SIZE) {
					const batch = articles.slice(i, i + BATCH_SIZE);
					if (batch.length === 0) continue;

					const queries = batch.map((news) =>
						db
							.insert(schema.articles)
							.values({
								id: news.id,
								publishedAt: news.publishedAt,
								regionCode: news.regionCode,
								regionName: news.regionName,
								title: news.title,
								updatedAt: new Date(),
								url: news.url,
							})
							.onConflictDoUpdate({
								target: schema.articles.id,
								set: {
									publishedAt: news.publishedAt,
									regionCode: news.regionCode,
									regionName: news.regionName,
									title: news.title,
									updatedAt: new Date(),
									url: news.url,
								},
							}),
					);

					await db.batch(
						queries as [(typeof queries)[0], ...Array<(typeof queries)[0]>],
					);
				}
			});

			logger.workflows.news.info(
				`Processed news page ${pageNum}/${endPage} (${articles.length} articles)`,
			);

			if (pageNum < endPage)
				await step.sleep(`delay-after-news-page-${pageNum}`, '1 second');
		}

		const end = Date.now();
		const totalPages = endPage - startPage + 1;

		logger.workflows.news.info(
			`Completed news scraper (pages ${startPage}-${endPage}, ${totalPages} pages) in ${end - start}ms`,
		);
	}
}
