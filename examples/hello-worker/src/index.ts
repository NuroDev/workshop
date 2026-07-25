export default {
	fetch(request: Request): Response {
		const { pathname } = new URL(request.url);

		if (pathname === '/json') {
			return Response.json({ ok: true, runtime: 'workerd' });
		}

		return new Response(`Hello from ${pathname}!`);
	},
};
