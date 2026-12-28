import { afterEach, describe, it, vi } from 'vite-plus/test';

import { getPresenceUrl } from '#/utils/presence-url.ts';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('getPresenceUrl', () => {
	it.for([
		{
			base: 'https://presence.example.com',
			expected: 'wss://presence.example.com/123',
			name: 'an https origin',
		},
		{
			base: 'http://localhost:8787/presence',
			expected: 'ws://localhost:8787/presence/123',
			name: 'an http path',
		},
		{
			base: 'wss://presence.example.com/presence',
			expected: 'wss://presence.example.com/presence/123',
			name: 'a wss path',
		},
		{
			base: 'ws://localhost:8787',
			expected: 'ws://localhost:8787/123',
			name: 'a ws origin',
		},
		{
			base: 'https://presence.example.com/presence/',
			expected: 'wss://presence.example.com/presence/123',
			name: 'a path with a trailing slash',
		},
		{
			base: new URL('https://presence.example.com/presence?v=1'),
			expected: 'wss://presence.example.com/presence/123?v=1',
			name: 'a URL with a query',
		},
	])('appends the user ID to $name', ({ base, expected }, { expect }) => {
		expect(getPresenceUrl(base, '123')).toBe(expected);
	});

	it.for([
		{
			base: '/presence',
			expected: 'wss://example.com/presence/123',
			name: 'a path',
			page: 'https://example.com/about',
		},
		{
			base: 'presence',
			expected: 'ws://localhost:4321/blog/presence/123',
			name: 'a relative path',
			page: 'http://localhost:4321/blog/post',
		},
	])('resolves $name against the page', ({ base, expected, page }, { expect }) => {
		vi.stubGlobal('location', new URL(page));

		expect(getPresenceUrl(base, '123')).toBe(expected);
	});
});
