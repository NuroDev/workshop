import type { CollectionEntry } from 'astro:content';

/**
 * Filter out draft posts in production.
 *
 * @param post - The post to filter
 *
 * @returns Whether the post should be included
 */
export function filterPosts(post: CollectionEntry<'posts'>): boolean {
	return import.meta.env.DEV || !post.data.draft;
}
