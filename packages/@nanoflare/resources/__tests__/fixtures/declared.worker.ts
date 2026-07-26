import { cf } from '~/index';

export default cf.worker({
	compatibilityDate: '2026-06-01',
	fetch: (request) => Response.json({ ok: true, path: new URL(request.url).pathname }),
	name: 'declared-worker',
});
