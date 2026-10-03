import { describe, expect, it } from 'vite-plus/test';
import { ID_PREFIXES } from '~/lib/id-prefixes';

describe('ID_PREFIXES', () => {
	it('exposes a stable short prefix for every model', () => {
		expect(ID_PREFIXES).toEqual({
			account: 'acc',
			dataExport: 'de',
			passkey: 'pk',
			'rate-limit': 'rl',
			session: 'ses',
			twoFactor: 'tf',
			user: 'usr',
			verification: 'ver',
		});
	});

	it('has unique prefixes across all models', () => {
		const prefixes = Object.values(ID_PREFIXES);
		expect(new Set(prefixes).size).toBe(prefixes.length);
	});

	it('uses short (<= 3 char) prefixes', () => {
		for (const prefix of Object.values(ID_PREFIXES)) {
			expect(prefix.length).toBeLessThanOrEqual(3);
			expect(prefix).toMatch(/^[a-z]+$/);
		}
	});
});
