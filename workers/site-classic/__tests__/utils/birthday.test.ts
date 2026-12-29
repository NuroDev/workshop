import { describe, it } from 'vite-plus/test';

import { isBirthday } from '#/utils/birthday.ts';

describe('isBirthday', () => {
	it.for([
		{
			date: new Date(2_027, 7, 9),
			expected: true,
		},
		{
			date: new Date(2_027, 7, 9, 23, 59),
			expected: true,
		},
		{
			date: new Date(2_027, 7, 10),
			expected: false,
		},
		{
			date: new Date(2_027, 8, 9),
			expected: false,
		},
	])('is $expected on $date', ({ date, expected }, { expect }) => {
		expect(isBirthday(date)).toBe(expected);
	});
});
