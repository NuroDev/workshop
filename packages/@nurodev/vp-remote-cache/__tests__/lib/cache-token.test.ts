import { describe, it } from 'vite-plus/test';

import { checkCacheToken } from '#/lib/cache-token.ts';
import { getCode } from '#/tests/helpers/result.ts';

describe('`checkCacheToken`', () => {
	it('accepts the right token', async ({ expect }) => {
		const checked = await checkCacheToken('secret', 'secret');
		expect(getCode(checked)).toBeNull();
	});

	it.for([
		{
			expected: 'secret',
			given: undefined,
			name: 'no token',
		},
		{
			expected: 'secret',
			given: '',
			name: 'an empty token',
		},
		{
			expected: 'secret',
			given: 'Secret',
			name: 'another token of the same length',
		},
		{
			expected: 'secret',
			given: 'secret2',
			name: 'a longer token',
		},
		{
			expected: '',
			given: '',
			name: 'an empty token when none is set',
		},
		{
			expected: '',
			given: 'secret',
			name: 'a token when none is set',
		},
		{
			expected: '',
			given: undefined,
			name: 'no token when none is set',
		},
	])('refuses $name', async ({ expected, given }, { expect }) => {
		const checked = await checkCacheToken(given, expected);
		expect(getCode(checked)).toBe('invalid_cache_token');
	});
});
