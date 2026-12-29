import { describe, it, vi } from 'vite-plus/test';

import { createGateway } from '#/gateway.ts';

const ORIGIN = 'https://example.com';

const handleRequest = createGateway({
	defaultDesign: 'plain',
	designs: {
		plain: 'DESIGN_PLAIN',
		retro: 'DESIGN_RETRO',
	},
});

function stubDesign(name: string): Pick<Fetcher, 'fetch'> {
	return {
		fetch: async (input, init) => {
			const request = new Request(input, init);
			const body = await request.text();
			return new Response(`${name}: ${request.method} ${request.url} ${body}`, {
				headers: {
					'Cache-Control': 'max-age=60',
					Vary: 'Accept',
				},
				status: 203,
			});
		},
	};
}

const DESIGNS = {
	DESIGN_PLAIN: stubDesign('plain'),
	DESIGN_RETRO: stubDesign('retro'),
};

async function send(
	path: string,
	headers: Record<string, string> = {},
): Promise<Response> {
	const request = new Request(new URL(path, ORIGIN), {
		headers,
	});
	return handleRequest(request, DESIGNS);
}

describe('a request for a page', () => {
	it.for([
		{
			cookie: '',
			design: 'plain',
			visitor: 'has no cookie',
		},
		{
			cookie: 'design=retro',
			design: 'retro',
			visitor: 'picked a design',
		},
		{
			cookie: 'a=1; design=retro; b=2',
			design: 'retro',
			visitor: 'has other cookies too',
		},
		{
			cookie: 'old-design=retro',
			design: 'plain',
			visitor: 'has a cookie with a similar name',
		},
		{
			cookie: 'design=removed',
			design: 'plain',
			visitor: 'picked a design that is not registered',
		},
		{
			cookie: 'design=toString',
			design: 'plain',
			visitor: 'names a property that every object has',
		},
	])(
		'goes to the $design design when the visitor $visitor',
		async ({ cookie, design }, { expect }) => {
			const response = await send('/posts/?page=2', {
				Cookie: cookie,
			});

			const body = await response.text();
			expect(body).toBe(`${design}: GET ${ORIGIN}/posts/?page=2 `);
		},
	);

	it('keeps the status and headers of the design, and varies on the cookie', async ({
		expect,
	}) => {
		const response = await send('/');

		expect(response.status).toBe(203);
		expect(response.headers.get('Cache-Control')).toBe('max-age=60');
		expect(response.headers.get('Vary')).toBe('Accept, Cookie');
	});

	it('reaches the design with its method and body', async ({ expect }) => {
		const request = new Request(`${ORIGIN}/form`, {
			body: 'hello',
			method: 'POST',
		});
		const response = await handleRequest(request, DESIGNS);

		const body = await response.text();
		expect(body).toBe(`plain: POST ${ORIGIN}/form hello`);
	});
});

describe('a request for an asset', () => {
	it('goes to the design in its path, whatever the cookie says', async ({ expect }) => {
		const response = await send('/_design/plain/app.css', {
			Cookie: 'design=retro',
		});

		const body = await response.text();
		expect(body).toBe(`plain: GET ${ORIGIN}/_design/plain/app.css `);
		expect(response.headers.get('Vary')).toBe('Accept');
	});

	it('goes to the design in the cookie when its path names no registered design', async ({
		expect,
	}) => {
		const response = await send('/_design/removed/app.css', {
			Cookie: 'design=retro',
		});

		const body = await response.text();
		expect(body).toBe(`retro: GET ${ORIGIN}/_design/removed/app.css `);
		expect(response.headers.get('Vary')).toBe('Accept, Cookie');
	});
});

describe('a switch of design', () => {
	it.for([
		{
			location: `${ORIGIN}/posts/?page=2`,
			referer: `${ORIGIN}/posts/?page=2`,
			source: 'a page of the site',
		},
		{
			location: '/',
			referer: 'https://other.example/posts/',
			source: 'another site',
		},
		{
			location: '/',
			referer: 'not a URL',
			source: 'a malformed referer',
		},
		{
			location: '/',
			referer: '',
			source: 'no page',
		},
	])('from $source leads to $location', async ({ location, referer }, { expect }) => {
		const response = await send('/design/retro', {
			Referer: referer,
		});

		expect(response.status).toBe(303);
		expect(response.headers.get('Location')).toBe(location);
		expect(response.headers.get('Cache-Control')).toBe('no-store');
	});

	it('is remembered for a year', async ({ expect }) => {
		const response = await send('/design/retro');

		expect(response.headers.getSetCookie()).toEqual([
			'design=retro; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly; Secure',
		]);
	});

	it('to a design that is not registered answers with a 404', async ({ expect }) => {
		const response = await send('/design/removed');

		expect(response.status).toBe(404);
		expect(response.headers.getSetCookie()).toEqual([]);
	});
});

describe('a design that does not answer', () => {
	it.for([
		{
			path: '/',
		},
		{
			path: '/_design/plain/app.css',
		},
	])('turns $path into a 502, and is logged', async ({ path }, { expect }) => {
		using logged = vi.spyOn(console, 'error').mockImplementation(() => {});

		const response = await handleRequest(new Request(new URL(path, ORIGIN)), {
			...DESIGNS,
			DESIGN_PLAIN: {
				fetch: async () => {
					throw new Error('unreachable');
				},
			},
		});

		expect(response.status).toBe(502);
		expect(response.headers.get('Content-Type')).toContain('text/plain');
		const body = await response.text();
		expect(body).toBe('The site is unavailable');
		expect(logged).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				design: 'plain',
				message: 'The design plain did not answer',
			}),
		);
	});
});
