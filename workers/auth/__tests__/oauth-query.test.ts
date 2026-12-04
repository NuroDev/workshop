import { describe, expect, it } from 'vite-plus/test';

import { signedOAuthQuery } from '#/lib/oauth-query.ts';

describe('signedOAuthQuery', () => {
	it('keeps the signature and the signed parameters only', () => {
		const search =
			'?client_id=abc&state=s&utm=x&ba_param=ba_param&ba_param=client_id&ba_param=state&sig=SIG';

		expect(signedOAuthQuery(search)).toBe(
			'client_id=abc&state=s&ba_param=ba_param&ba_param=client_id&ba_param=state&sig=SIG',
		);
	});

	it('is undefined outside an OAuth flow', () => {
		expect(signedOAuthQuery('')).toBeUndefined();
		expect(signedOAuthQuery('?client_id=abc&sig=SIG')).toBeUndefined();
	});
});
