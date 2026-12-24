import { describe, expectTypeOf, it } from 'vite-plus/test';

import { createIdFactory } from '#/id.ts';

const ids = createIdFactory({
	project: {
		prefix: 'prj',
	},
	user: {
		len: 16,
		prefix: 'usr',
	},
});

describe('createIdFactory', () => {
	it.for([
		{
			kind: 'project',
			len: 24,
			prefix: 'prj_',
		},
		{
			kind: 'user',
			len: 16,
			prefix: 'usr_',
		},
	] as const)(
		'generates `$prefix` followed by $len alphabet characters',
		({ kind, len, prefix }, { expect }) => {
			const id = ids[kind].generate();

			expect(id.startsWith(prefix)).toBe(true);
			const random = id.slice(prefix.length);
			expect(random).toHaveLength(len);
			expect(random).toMatch(/^[1-9A-HJ-NP-Za-km-z]+$/u);
		},
	);

	it('generates a different ID each time', ({ expect }) => {
		expect(ids.project.generate()).not.toBe(ids.project.generate());
	});

	it('verifies an ID of its own kind', ({ expect }) => {
		expect(ids.project.verify(ids.project.generate())).toBe(true);
		expect(ids.user.verify(ids.user.generate())).toBe(true);
	});

	it('verifies a well-formed ID it did not generate', ({ expect }) => {
		expect(ids.project.verify('prj_fKusuLcXQZij5x7URG98aP2z')).toBe(true);
	});

	it('rejects an ID of another kind', ({ expect }) => {
		expect(ids.user.verify(ids.project.generate())).toBe(false);
		expect(ids.project.verify(ids.user.generate())).toBe(false);
	});

	it.for([
		{
			name: 'a number',
			value: 1,
		},
		{
			name: 'null',
			value: null,
		},
		{
			name: 'an ID without its prefix',
			value: 'fKusuLcXQZij5x7URG98aP2z',
		},
		{
			name: 'an ID without its separator',
			value: 'prjfKusuLcXQZij5x7URG98aP2z',
		},
		{
			name: 'an ID that is too short',
			value: 'prj_fKusuLcXQZij5x7URG98aP2',
		},
		{
			name: 'an ID that is too long',
			value: 'prj_fKusuLcXQZij5x7URG98aP2zz',
		},
		{
			name: 'an ID with a character outside the alphabet',
			value: 'prj_0KusuLcXQZij5x7URG98aP2z',
		},
	])('rejects $name', ({ value }, { expect }) => {
		expect(ids.project.verify(value)).toBe(false);
	});
});

describe('createIdFactory types', () => {
	it('type each ID with its literal prefix', () => {
		expectTypeOf(ids.project.generate()).toEqualTypeOf<`prj_${string}`>();
		expectTypeOf(ids.user.generate()).toEqualTypeOf<`usr_${string}`>();
	});

	it('narrow a verified value to its kind', () => {
		const value: unknown = ids.project.generate();
		if (!ids.project.verify(value)) return;

		expectTypeOf(value).toEqualTypeOf<`prj_${string}`>();
	});

	it('have only the configured kinds', () => {
		// @ts-expect-error -- `team` is not a configured kind.
		expectTypeOf(ids.team).toBeUnknown();
	});
});
