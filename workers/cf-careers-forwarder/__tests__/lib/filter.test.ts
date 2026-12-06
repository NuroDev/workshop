import { describe, expect, it } from 'vite-plus/test';

import { matchesTrustSafetyLondon } from '#/lib/filter.ts';
import { GreenhouseJobsSchema } from '#/lib/greenhouse.ts';
import type { GreenhouseJob } from '#/lib/greenhouse.ts';
import { greenhouseJobsFixture } from '#/tests/fixtures/greenhouse-jobs.ts';

const jobs = GreenhouseJobsSchema.parse(greenhouseJobsFixture).jobs;

function jobById(id: number): GreenhouseJob {
	const job = jobs.find((candidate) => candidate.id === id);
	if (!job) throw new Error(`fixture missing job ${id}`);
	return job;
}

describe('matchesTrustSafetyLondon', () => {
	it('accepts a Trust & Safety role with a London office', () => {
		expect(matchesTrustSafetyLondon(jobById(1001))).toBe(true);
	});

	it('normalizes "Trust and Safety" and "London, UK"', () => {
		expect(matchesTrustSafetyLondon(jobById(1005))).toBe(true);
	});

	it('rejects a Trust & Safety role with no London office', () => {
		expect(matchesTrustSafetyLondon(jobById(1002))).toBe(false);
	});

	it('rejects a London role that is not Trust & Safety', () => {
		expect(matchesTrustSafetyLondon(jobById(1003))).toBe(false);
	});

	it('rejects a role matching neither condition', () => {
		expect(matchesTrustSafetyLondon(jobById(1004))).toBe(false);
	});

	it('selects exactly the two expected roles from the fixture', () => {
		const matched = jobs.filter(matchesTrustSafetyLondon).map((job) => job.id);
		expect(matched).toEqual([1001, 1005]);
	});
});
