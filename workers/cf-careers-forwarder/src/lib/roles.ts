import { safeFetch } from '@nurodev/workers-utils/fetch';
import type { FetchError } from '@nurodev/workers-utils/fetch';
import type { Result } from 'better-result';

import { OfficesSchema } from '#/schemas/offices.schema.ts';
import type { Offices } from '#/schemas/offices.schema.ts';

const OFFICES_URL = 'https://boards-api.greenhouse.io/v1/boards/cloudflare/offices';
const OFFICES_TIMEOUT_MS = 30_000;

export interface Role {
	department: string;
	id: string;
	offices: Array<string>;
	title: string;
	url: string;
}

/**
 * Fetches the open Trust & Safety roles that have a London office.
 */
export async function fetchRoles(): Promise<Result<Array<Role>, FetchError>> {
	const board = await safeFetch(OFFICES_URL, {
		schema: OfficesSchema,
		timeout: OFFICES_TIMEOUT_MS,
	});

	return board.map(({ offices }) =>
		collectTrustSafetyRoles(offices).filter((role) => role.offices.some(isLondon)),
	);
}

/**
 * Greenhouse lists a role once under each of its offices.
 */
function collectTrustSafetyRoles(offices: Offices['offices']): Array<Role> {
	const roles = new Map<string, Role>();

	for (const office of offices) {
		for (const department of office.departments) {
			if (!isTrustSafety(department.name)) continue;

			for (const job of department.jobs) {
				const id = String(job.id);
				const role = roles.get(id) ?? {
					department: department.name,
					id,
					offices: [],
					title: job.title,
					url: job.absolute_url,
				};
				role.offices.push(office.name);
				roles.set(id, role);
			}
		}
	}

	return [...roles.values()];
}

function isLondon(office: string): boolean {
	return office.toLowerCase().includes('london');
}

function isTrustSafety(department: string): boolean {
	return /trust\s+(?:&|and)\s+safety/iu.test(department);
}
