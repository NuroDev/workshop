import { describe, it } from 'vite-plus/test';

import { EventSchema, PostSchema, SocialLinkSchema } from '#/schemas/content.schema.ts';

const EVENT = {
	date: '2024-05-26T00:00:00.000Z',
	icon: 'rocket',
	title: 'Launched',
};
const POST = {
	description: 'A post.',
	icon: 'cloud',
	publishedAt: '2024-12-02',
	title: 'Post',
};
const SOCIAL_LINK = {
	icon: 'github',
	name: 'GitHub',
	url: 'https://github.com/nurodev',
};

describe('the content schemas', () => {
	it('show an event unless it is hidden', ({ expect }) => {
		expect(EventSchema.parse(EVENT)).toEqual({
			...EVENT,
			date: new Date(EVENT.date),
			hidden: false,
		});
	});

	it('publish a post unless it is a draft or archived', ({ expect }) => {
		expect(PostSchema.parse(POST)).toEqual({
			...POST,
			archived: false,
			draft: false,
			publishedAt: new Date(POST.publishedAt),
		});
	});

	it.for([
		{
			entry: EVENT,
			name: 'an event',
			schema: EventSchema,
		},
		{
			entry: POST,
			name: 'a post',
			schema: PostSchema,
		},
		{
			entry: SOCIAL_LINK,
			name: 'a social link',
			schema: SocialLinkSchema,
		},
	])('reject $name with a misspelled field', ({ entry, schema }, { expect }) => {
		expect(schema.safeParse(entry).success).toBe(true);
		expect(
			schema.safeParse({
				...entry,
				titel: 'Typo',
			}).success,
		).toBe(false);
	});

	it.for([
		{
			entry: EVENT,
			name: 'an event',
			schema: EventSchema,
		},
		{
			entry: POST,
			name: 'a post',
			schema: PostSchema,
		},
		{
			entry: SOCIAL_LINK,
			name: 'a social link',
			schema: SocialLinkSchema,
		},
	])('reject $name with an unknown icon', ({ entry, schema }, { expect }) => {
		expect(
			schema.safeParse({
				...entry,
				icon: 'not-an-icon',
			}).success,
		).toBe(false);
	});
});
