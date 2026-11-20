import type { CollectionEntry } from 'astro:content';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { filterPosts } from '#/utils/content.ts';

function post(
	id: string,
	flags: { archived?: boolean; draft?: boolean } = {},
): CollectionEntry<'posts'> {
	return {
		collection: 'posts',
		data: {
			archived: flags.archived ?? false,
			description: id,
			draft: flags.draft ?? false,
			icon: 'Newspaper',
			publishedAt: new Date(2026, 0, 1),
			title: id,
		},
		id,
	};
}

const PUBLISHED = post('published');
const DRAFT = post('draft', { draft: true });
const ARCHIVED = post('archived', { archived: true });
const ARCHIVED_DRAFT = post('archived-draft', { archived: true, draft: true });
const POSTS = [PUBLISHED, DRAFT, ARCHIVED, ARCHIVED_DRAFT];

function ids(options: Parameters<typeof filterPosts>[0]): Array<string> {
	return POSTS.filter(filterPosts(options)).map(({ id }) => id);
}

describe('filterPosts', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('excludes drafts by default in production builds', () => {
		vi.stubEnv('DEV', false);

		expect(ids({ archived: true })).toEqual(['published', 'archived']);
		expect(ids({ archived: false })).toEqual(['published']);
	});

	it('includes drafts by default in development', () => {
		vi.stubEnv('DEV', true);

		expect(ids({ archived: true })).toEqual([
			'published',
			'draft',
			'archived',
			'archived-draft',
		]);
		expect(ids({ archived: false })).toEqual(['published', 'draft']);
	});

	it('lets an explicit draft option override the environment default', () => {
		vi.stubEnv('DEV', true);
		expect(ids({ archived: false, draft: false })).toEqual(['published']);

		vi.stubEnv('DEV', false);
		expect(ids({ archived: false, draft: true })).toEqual(['published', 'draft']);
	});

	it('excludes archived posts unless asked for them', () => {
		expect(ids({ archived: false, draft: true })).toEqual(['published', 'draft']);
		expect(ids({ archived: true, draft: false })).toEqual(['published', 'archived']);
	});
});
