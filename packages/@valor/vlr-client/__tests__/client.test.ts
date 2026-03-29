import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BASE_URL, EVENT_REGION_CODES, EVENT_TIER_CODES } from '~/constants';
import { client } from '~/index';

const server = setupServer();

beforeAll(() =>
	server.listen({
		onUnhandledRequest: 'error',
	}),
);

afterEach(() => server.resetHandlers());

afterAll(() => server.close());

describe('client', () => {
	describe('GET /events', () => {
		it('should fetch events without query params', async () => {
			const mockData = [
				{
					id: 1,
					title: 'Event 1',
				},
			];

			server.use(
				http.get(`${BASE_URL}/events`, ({ request }) => {
					const url = new URL(request.url);
					expect(url.searchParams.has('region')).toBe(false);
					expect(url.searchParams.has('tier')).toBe(false);
					return HttpResponse.json(mockData);
				}),
			);

			const response = await client.events.$get({
				query: {},
			});
			expect(response.status).toBe(200);

			const data = await response.json();
			expect(data).toEqual(mockData);
		});

		it('should fetch events with `tier` and `region` query params', async () => {
			const mockData = [
				{
					id: 2,
					title: 'Event 2',
				},
			];

			server.use(
				http.get(`${BASE_URL}/events`, ({ request }) => {
					const url = new URL(request.url);
					expect(url.searchParams.get('region')).toBe(EVENT_REGION_CODES.EMEA);
					expect(url.searchParams.get('tier')).toBe(EVENT_TIER_CODES.VCT);
					return HttpResponse.json(mockData);
				}),
			);

			const response = await client.events.$get({
				query: {
					region: EVENT_REGION_CODES.EMEA,
					tier: EVENT_TIER_CODES.VCT,
				},
			});
			expect(response.status).toBe(200);

			const data = await response.json();
			expect(data).toEqual(mockData);
		});

		it('should fetch events with "all" `tier` and `region`', async () => {
			const mockData = [
				{
					id: 3,
					title: 'Event 3',
				},
			];

			server.use(
				http.get(`${BASE_URL}/events`, ({ request }) => {
					const url = new URL(request.url);
					expect(url.searchParams.get('region')).toBe(EVENT_REGION_CODES.ALL);
					expect(url.searchParams.get('tier')).toBe(EVENT_TIER_CODES.ALL);
					return HttpResponse.json(mockData);
				}),
			);

			const response = await client.events.$get({
				query: {
					region: EVENT_REGION_CODES.ALL,
					tier: EVENT_TIER_CODES.ALL,
				},
			});
			expect(response.status).toBe(200);

			const data = await response.json();
			expect(data).toEqual(mockData);
		});
	});

	describe('GET /event/:id/:slug', () => {
		it('should fetch an event by `id` and `slug`', async () => {
			const mockData = {
				id: 2787,
				title: 'VCT Stage 1',
			};

			server.use(
				http.get(`${BASE_URL}/event/:id/:slug`, ({ params }) => {
					expect(params.id).toBe('2787');
					expect(params.slug).toBe('vct-stage-1');
					return HttpResponse.json(mockData);
				}),
			);

			const response = await client.event[':id'][':slug'].$get({
				param: {
					id: '2787',
					slug: 'vct-stage-1',
				},
			});
			expect(response.status).toBe(200);

			const data = await response.json();
			expect(data).toEqual(mockData);
		});
	});

	describe('GET /matches', () => {
		it('should fetch matches without query params', async () => {
			const mockData = [{ id: 1, name: 'Match 1' }];

			server.use(
				http.get(`${BASE_URL}/matches`, ({ request }) => {
					const url = new URL(request.url);
					expect(url.searchParams.has('page')).toBe(false);
					return HttpResponse.json(mockData);
				}),
			);

			const response = await client.matches.$get({
				query: {},
			});
			expect(response.status).toBe(200);

			const data = await response.json();
			expect(data).toEqual(mockData);
		});

		it('should fetch matches with page query param', async () => {
			const mockData = [{ id: 2, name: 'Match 2' }];

			server.use(
				http.get(`${BASE_URL}/matches`, ({ request }) => {
					const url = new URL(request.url);
					expect(url.searchParams.get('page')).toBe('2');
					return HttpResponse.json(mockData);
				}),
			);

			const response = await client.matches.$get({
				query: {
					page: '2',
				},
			});
			expect(response.status).toBe(200);

			const data = await response.json();
			expect(data).toEqual(mockData);
		});
	});

	describe('GET /matches/results', () => {
		it('should fetch match results without query params', async () => {
			const mockData = [{ id: 1, name: 'Result 1' }];

			server.use(
				http.get(`${BASE_URL}/matches/results`, () =>
					HttpResponse.json(mockData),
				),
			);

			const response = await client.matches.results.$get({
				query: {},
			});
			expect(response.status).toBe(200);

			const data = await response.json();
			expect(data).toEqual(mockData);
		});

		it('should fetch match results with page query param', async () => {
			const mockData = [{ id: 2, name: 'Result 2' }];

			server.use(
				http.get(`${BASE_URL}/matches/results`, ({ request }) => {
					const url = new URL(request.url);
					expect(url.searchParams.get('page')).toBe('3');
					return HttpResponse.json(mockData);
				}),
			);

			const response = await client.matches.results.$get({
				query: {
					page: '3',
				},
			});
			expect(response.status).toBe(200);

			const data = await response.json();
			expect(data).toEqual(mockData);
		});
	});

	describe('GET /:id/:slug', () => {
		it('should fetch a match by id and slug', async () => {
			const mockData = { id: 12345, slug: 'team-a-vs-team-b' };

			server.use(
				http.get(`${BASE_URL}/:id/:slug`, ({ params }) => {
					expect(params.id).toBe('12345');
					expect(params.slug).toBe('team-a-vs-team-b');
					return HttpResponse.json(mockData);
				}),
			);

			const response = await client[':id'][':slug'].$get({
				param: {
					id: '12345',
					slug: 'team-a-vs-team-b',
				},
			});
			expect(response.status).toBe(200);

			const data = await response.json();
			expect(data).toEqual(mockData);
		});
	});

	describe('GET /:id', () => {
		it('should fetch a match by id without slug', async () => {
			const mockData = { id: 12345 };

			server.use(
				http.get(`${BASE_URL}/:id`, ({ params }) => {
					expect(params.id).toBe('12345');
					return HttpResponse.json(mockData);
				}),
			);

			const response = await client[':id'].$get({
				param: {
					id: '12345',
				},
			});
			expect(response.status).toBe(200);

			const data = await response.json();
			expect(data).toEqual(mockData);
		});

		it('should handle not found responses for id-only route', async () => {
			server.use(
				http.get(`${BASE_URL}/:id`, () =>
					HttpResponse.json(
						{ data: null, error: 'Match not found' },
						{ status: 404 },
					),
				),
			);

			const response = await client[':id'].$get({
				param: {
					id: '99999',
				},
			});
			expect(response.status).toBe(404);

			const data = await response.json();
			expect(data).toEqual({ data: null, error: 'Match not found' });
		});
	});

	describe('error handling', () => {
		it('should handle server error responses', async () => {
			server.use(
				http.get(`${BASE_URL}/matches`, () =>
					HttpResponse.json(
						{ error: 'Internal Server Error' },
						{ status: 500 },
					),
				),
			);

			const response = await client.matches.$get({
				query: {},
			});
			expect(response.status).toBe(500);
			expect(response.ok).toBe(false);

			const data = await response.json();
			expect(data).toEqual({ error: 'Internal Server Error' });
		});

		it('should handle not found responses', async () => {
			server.use(
				http.get(`${BASE_URL}/:id/:slug`, () =>
					HttpResponse.json(
						{ data: null, error: 'Match not found' },
						{ status: 404 },
					),
				),
			);

			const response = await client[':id'][':slug'].$get({
				param: {
					id: '99999',
					slug: 'nonexistent',
				},
			});
			expect(response.status).toBe(404);

			const data = await response.json();
			expect(data).toEqual({ data: null, error: 'Match not found' });
		});

		it('should handle network errors', async () => {
			server.use(http.get(`${BASE_URL}/matches`, () => HttpResponse.error()));

			await expect(
				client.matches.$get({
					query: {},
				}),
			).rejects.toThrow();
		});
	});
});
