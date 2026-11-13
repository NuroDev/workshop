import type { GreenhouseJob } from '#/lib/greenhouse.ts';

/**
 * Trust & Safety lives under Greenhouse's `Legal, Policy, Trust & Safety` department.
 *
 * We match the normalized department name containing this phrase so the filter survives
 * the department being renamed around its edges.
 */
const TRUST_SAFETY_DEPARTMENT = 'trust & safety';

/**
 * London is matched against the role's office names (e.g. `London, United Kingdom`)
 */
const LONDON_OFFICE = 'london';

/**
 * Lowercases, unifies the word `and` with `&`, and collapses whitespace so
 * `Trust and Safety` and `Trust & Safety` compare equal.
 */
function normalize(value: string): string {
	return value
		.toLowerCase()
		.replace(/\band\b/g, '&')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Whether a role is in the Trust & Safety department **and** has a London
 * office — the two conditions we watch for.
 *
 * @param job - A validated Greenhouse job.
 *
 * @returns `true` when the role matches both conditions.
 */
export function matchesTrustSafetyLondon(job: GreenhouseJob): boolean {
	const inTrustSafety = job.departments.some((department) =>
		normalize(department.name).includes(TRUST_SAFETY_DEPARTMENT),
	);
	if (!inTrustSafety) return false;

	return job.offices.some((office) => normalize(office.name).includes(LONDON_OFFICE));
}
