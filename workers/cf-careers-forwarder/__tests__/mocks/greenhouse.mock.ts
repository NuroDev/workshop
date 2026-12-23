import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';

const OFFICES_URL = 'https://boards-api.greenhouse.io/v1/boards/cloudflare/offices';

interface Listing {
	department?: string;
	id: number;
	offices?: Array<string>;
	title?: string;
}

/**
 * Serves `listings` the way Greenhouse does, with each job under every office it has.
 */
export function mockGreenhouse(listings: Array<Listing>): void {
	const offices = new Map<string, Array<unknown>>();
	for (const listing of listings) {
		const {
			department = 'Legal, Policy, Trust & Safety',
			id,
			offices: names = ['London, United Kingdom'],
			title = `Role ${id}`,
		} = listing;

		for (const name of names) {
			const departments = offices.get(name) ?? [];
			departments.push({
				id: 1,
				jobs: [
					{
						absolute_url: `https://boards.greenhouse.io/cloudflare/jobs/${id}`,
						id,
						title,
					},
				],
				name: department,
			});
			offices.set(name, departments);
		}
	}

	mockGreenhouseResponse(() =>
		HttpResponse.json({
			offices: [...offices].map(([name, departments]) => ({
				departments,
				id: 1,
				name,
			})),
		}),
	);
}

/**
 * Serves whatever `respond` returns as the offices.
 */
export function mockGreenhouseResponse(respond: () => Response): void {
	server.use(http.get(OFFICES_URL, respond));
}
