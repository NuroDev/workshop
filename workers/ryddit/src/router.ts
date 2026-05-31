import type { FetchError } from '@result/fetch';
import { matchErrorPartial, Result } from 'better-result';
import type { Context } from 'hono';
import { trimTrailingSlash } from 'hono/trailing-slash';
import { REDDIT_BASE } from '~/constants';
import { renderOEmbed } from '~/embed/oembed';
import { renderError, renderPost } from '~/embed/render';
import { cachePost } from '~/middleware/cache';
import {
	fetchPostById,
	fetchPostByPermalink,
	resolveShareLink,
	ShareLinkError,
} from '~/reddit/client';
import { parsePost } from '~/reddit/parse';
import type { RedditPostResponse } from '~/reddit/schema';
import { isCrawler } from '~/utils/crawler';
import { createApp } from '~/utils/hono';
import { parsePermalink } from '~/utils/permalink';

export const app = createApp()
	.use(trimTrailingSlash())
	.get('/', (c) => c.redirect(REDDIT_BASE, 307))
	.get('/robots.txt', (c) => c.text('User-agent: *\nDisallow: /\n'))
	.get('/oembed', (c) =>
		c.json(
			renderOEmbed({
				author: c.req.query('author'),
				authorUrl: c.req.query('authorUrl'),
				provider: c.req.query('provider'),
			}),
			200,
			{
				'cache-control': 'public, max-age=86400',
			},
		),
	)
	.get('/v/:id', async (c) => {
		const result = await fetchPostById(c.req.param('id'));
		if (result.isErr()) return c.notFound();

		const post = parsePost(result.value);
		if (!post?.video) return c.notFound();

		return c.redirect(post.video.fallbackUrl, 302);
	})
	.get('/v/r/:sub/comments/:id', async (c) => {
		const { id, sub } = c.req.param();

		const result = await fetchPostByPermalink(sub, id);
		if (result.isErr()) return c.notFound();

		const post = parsePost(result.value);
		if (!post?.video) return c.notFound();

		return c.redirect(post.video.fallbackUrl, 302);
	})
	.get('/r/:sub/comments/:id/:slug?', cachePost, (c) => {
		const { id, slug, sub } = c.req.param();
		const redditUrl = new URL(
			`/r/${sub}/comments/${id}${slug ? `/${slug}` : ''}`,
			REDDIT_BASE,
		);

		const isBot = isCrawler(c.req.header('user-agent'));
		if (!isBot) return c.redirect(redditUrl, 302);

		return buildEmbed(c, redditUrl, () => fetchPostByPermalink(sub, id));
	})
	.get('/r/:sub/s/:shareId', cachePost, (c) => {
		const { shareId, sub } = c.req.param();
		const redditUrl = new URL(`/r/${sub}/s/${shareId}`, REDDIT_BASE);

		const isBot = isCrawler(c.req.header('user-agent'));
		if (!isBot) return c.redirect(redditUrl, 302);

		return buildEmbed(c, redditUrl, async () => {
			const resolved = await resolveShareLink(sub, shareId);
			if (resolved.isErr()) return Result.err(resolved.error);

			const permalink = parsePermalink(resolved.value);
			if (!permalink)
				return Result.err(new ShareLinkError({ url: resolved.value }));

			return fetchPostByPermalink(permalink.subreddit, permalink.id);
		});
	})
	.get('/comments/:id', cachePost, (c) => {
		const { id } = c.req.param();
		const redditUrl = new URL(`/comments/${id}`, REDDIT_BASE);

		const isBot = isCrawler(c.req.header('user-agent'));
		if (!isBot) return c.redirect(redditUrl, 302);

		return buildEmbed(c, redditUrl, () => fetchPostById(id));
	})
	.get('/:id', cachePost, (c) => {
		const { id } = c.req.param();
		if (id.includes('.')) return c.notFound();

		const redditUrl = new URL(`/comments/${id}`, REDDIT_BASE);

		const isBot = isCrawler(c.req.header('user-agent'));
		if (!isBot) return c.redirect(redditUrl, 302);

		return buildEmbed(c, redditUrl, () => fetchPostById(id));
	});

async function buildEmbed(
	c: Context,
	redditUrl: URL,
	fetcher: () => Promise<Result<RedditPostResponse, FetchError | ShareLinkError>>,
): Promise<Response> {
	const result = await fetcher();
	if (result.isErr()) {
		const status = matchErrorPartial(
			result.error,
			{ HttpError: (e): 404 | 502 => (e.status === 404 ? 404 : 502) },
			(): 404 | 502 => 502,
		);
		console.warn(`Reddit fetch failed (${status}): ${result.error.message}`);
		return c.html(renderError(redditUrl.href), status, {
			'cache-control': 'no-store',
		});
	}

	const post = parsePost(result.value);
	if (!post) {
		console.info(`No renderable post for ${redditUrl}`);
		return c.html(renderError(redditUrl.href), 404, {
			'cache-control': 'no-store',
		});
	}

	const origin = new URL(c.req.url).origin;
	// `cachePost` middleware sets `Cache-Control` and caches the 200 embed.
	return c.html(renderPost(post, origin), 200);
}
