import { Result } from 'better-result';

import { ASSETS_FOLDER } from '#/designs.ts';
import { logger } from '#/logger.ts';

type DesignWorker = Pick<Fetcher, 'fetch'>;

export interface GatewayOptions<Design extends string, Binding extends string> {
	defaultDesign: NoInfer<Design>;
	designs: Readonly<Record<Design, Binding>>;
}

const COOKIE_NAME = 'design';
const COOKIE_MAX_AGE_SECONDS = 31_536_000;

const ASSET_ROUTE = new URLPattern({
	pathname: `/${ASSETS_FOLDER}/:name/*`,
});
const COOKIE = new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=(?<name>[^;]*)`, 'u');
const SWITCH_ROUTE = new URLPattern({
	pathname: '/design/:name',
});

/**
 * Creates the `fetch` handler that forwards each request to the Worker of one design. An
 * asset goes to the design that its path names, and any other request to the design in
 * the visitor's cookie. A request for `/design/<name>` sets that cookie.
 *
 * @param options The registered designs, and the default one
 * @returns A handler that needs a service binding for each registered design
 */
export function createGateway<Design extends string, Binding extends string>({
	defaultDesign,
	designs,
}: GatewayOptions<Design, Binding>): (
	request: Request,
	env: Readonly<Record<Binding, DesignWorker>>,
) => Promise<Response> {
	function isDesign(name: string | undefined): name is Design {
		return name !== undefined && Object.hasOwn(designs, name);
	}

	return async (request, env) => {
		const nextDesign = SWITCH_ROUTE.exec(request.url)?.pathname.groups.name;
		if (nextDesign !== undefined) {
			return isDesign(nextDesign)
				? switchDesign(request, nextDesign)
				: new Response('Unknown design', {
						status: 404,
					});
		}

		const assetDesign = ASSET_ROUTE.exec(request.url)?.pathname.groups.name;
		if (isDesign(assetDesign)) {
			return forward(request, assetDesign, env[designs[assetDesign]]);
		}

		const cookieDesign = COOKIE.exec(request.headers.get('Cookie') ?? '')?.groups
			?.name;
		const design = isDesign(cookieDesign) ? cookieDesign : defaultDesign;
		const upstream = await forward(request, design, env[designs[design]]);

		// The headers of a response from a service binding are immutable.
		const response = new Response(upstream.body, upstream);
		response.headers.append('Vary', 'Cookie');
		return response;
	};
}

async function forward(
	request: Request,
	design: string,
	worker: DesignWorker,
): Promise<Response> {
	const answer = await Result.tryPromise(async () => worker.fetch(request));

	return answer.match({
		err: (error) => {
			logger.error('The design {design} did not answer', {
				design,
				error,
			});
			return new Response('The site is unavailable', {
				status: 502,
			});
		},
		ok: (response) => response,
	});
}

function switchDesign(request: Request, design: string): Response {
	const { origin } = new URL(request.url);
	const referer = URL.parse(request.headers.get('Referer') ?? '');

	const cookie = [
		`${COOKIE_NAME}=${design}`,
		'Path=/',
		`Max-Age=${COOKIE_MAX_AGE_SECONDS}`,
		'SameSite=Lax',
		'HttpOnly',
		'Secure',
	].join('; ');

	return new Response(null, {
		headers: {
			'Cache-Control': 'no-store',
			Location: referer?.origin === origin ? referer.href : '/',
			'Set-Cookie': cookie,
		},
		status: 303,
	});
}
