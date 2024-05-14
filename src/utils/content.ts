import type { CollectionEntry } from 'astro:content';

/**
 * Filter out any posts that are drafts or archived
 *
 * @param post - The post to filter
 *
 * @returns A function that returns true if the post should be included
 */
export function filterPost(post: CollectionEntry<'posts'>): boolean {
	// In development, show everything
	if (import.meta.env.DEV) return true;

	// Hide any drafts in production
	if (import.meta.env.PROD && post.data.draft) return false;

	// Hide any archived posts
	if (post.data.archived) return false;

	return true;
}
