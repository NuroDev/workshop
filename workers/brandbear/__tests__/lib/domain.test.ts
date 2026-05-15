import { describe, expect, it } from 'vitest';
import { canonicaliseDomain } from '~/lib/domain';

describe('canonicaliseDomain', () => {
	it('lowercases and strips www', () => {
		const result = canonicaliseDomain('WWW.Vercel.com');
		expect(result.isOk()).toBe(true);
		if (result.isOk()) expect(result.value).toBe('vercel.com');
	});

	it('strips protocol, path, port, and query', () => {
		const result = canonicaliseDomain('https://acme.io:8080/some/path?q=1');
		expect(result.isOk()).toBe(true);
		if (result.isOk()) expect(result.value).toBe('acme.io');
	});

	it('rejects empty input', () => {
		const result = canonicaliseDomain('');
		expect(result.isErr()).toBe(true);
	});

	it('rejects single-label domains', () => {
		const result = canonicaliseDomain('localhost');
		expect(result.isErr()).toBe(true);
	});

	it('rejects invalid labels', () => {
		const result = canonicaliseDomain('-bad.com');
		expect(result.isErr()).toBe(true);
	});

	it('rejects bare IPv4 addresses', () => {
		const result = canonicaliseDomain('1.2.3.4');
		expect(result.isErr()).toBe(true);
	});

	it('accepts hyphenated labels', () => {
		const result = canonicaliseDomain('foo-bar.example.co.uk');
		expect(result.isOk()).toBe(true);
		if (result.isOk()) expect(result.value).toBe('foo-bar.example.co.uk');
	});
});
