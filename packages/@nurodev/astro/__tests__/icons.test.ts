import { describe, it } from 'vite-plus/test';

import { icons } from '#/icons.ts';
import { PostSchema } from '#/schemas/content.schema.ts';

const POST = {
	description: 'A post.',
	publishedAt: '2024-12-02',
	title: 'Post',
};

describe('the icons', () => {
	it('are named after their files', ({ expect }) => {
		expect(Object.keys(icons)).toContain('rocket');
	});

	it.for(
		Object.keys(icons).map((icon) => ({
			icon,
		})),
	)('let a post use `$icon`', ({ icon }, { expect }) => {
		expect(
			PostSchema.safeParse({
				...POST,
				icon,
			}).success,
		).toBe(true);
	});

	it('do not let a post use a name without a file', ({ expect }) => {
		expect(
			PostSchema.safeParse({
				...POST,
				icon: 'not-an-icon',
			}).success,
		).toBe(false);
	});
});
