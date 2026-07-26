// Imported from `@nanoflare/resources` rather than `nanoflare`: the umbrella's
// root export still re-exports the CLI and runtime, which are Node-only and
// cannot be bundled into a worker. Making the root worker-safe is tracked in
// the nanoflare package roadmap.
import { cf } from '@nanoflare/resources';

export default cf.worker({
	compatibilityDate: '2026-06-01',
	fetch: (request) => {
		const { pathname } = new URL(request.url);

		if (pathname === '/json') {
			return Response.json({ ok: true, runtime: 'workerd' });
		}

		return new Response(`Hello from ${pathname}!`);
	},
	name: 'hello-worker',
});
