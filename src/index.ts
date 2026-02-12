import { OpenAPIHono } from '@hono/zod-openapi';
import { apiReference } from '@scalar/hono-api-reference';
import { dbMiddleware } from '~/middleware/db';
import { rateLimitMiddleware } from '~/middleware/rate-limit';
import { eventsRouter } from '~/routes/events';
import { matchesRouter } from '~/routes/matches';
import { newsRouter } from '~/routes/news';
import { playersRouter } from '~/routes/players';
import { teamsRouter } from '~/routes/teams';
import { handleScheduled } from '~/scheduled/index';
import type { AppBindings, Env } from '~/types';

// ─── App ─────────────────────────────────────────────────────────────

const app = new OpenAPIHono<AppBindings>();

// Global middleware
app.use('/api/*', dbMiddleware);
app.use('/api/*', rateLimitMiddleware);

// Health check
app.get('/api/v1/health', (c) => {
	return c.json({
		status: 'ok',
		timestamp: new Date().toISOString(),
	});
});

// API routes
app.route('/api/v1/events', eventsRouter);
app.route('/api/v1/matches', matchesRouter);
app.route('/api/v1/teams', teamsRouter);
app.route('/api/v1/players', playersRouter);
app.route('/api/v1/news', newsRouter);

// OpenAPI documentation
app.doc('/api/openapi.json', {
	info: {
		description: 'Unofficial REST API for VLR.gg professional Valorant match data',
		title: 'Valor API',
		version: '1.0.0',
	},
	openapi: '3.1.0',
});

// Scalar API reference UI at root
app.get(
	'/',
	apiReference({
		spec: {
			url: '/api/openapi.json',
		},
		theme: 'kepler',
	}),
);

// ─── Exports ─────────────────────────────────────────────────────────

export default {
	fetch: app.fetch,
	async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
		ctx.waitUntil(handleScheduled(event, env));
	},
};

export { ScrapeEventsWorkflow } from '~/workflows/scrape-events';
export { ScrapeMatchDetailWorkflow } from '~/workflows/scrape-match-detail';
export { ScrapeMatchListWorkflow } from '~/workflows/scrape-match-list';
export { ScrapeNewsWorkflow } from '~/workflows/scrape-news';
