import { describe, expect, it } from 'vite-plus/test';

import { GreenhouseJobsSchema } from '../../src/lib/greenhouse';
import { greenhouseJobsFixture } from '../fixtures/greenhouse-jobs';

describe('GreenhouseJobsSchema', () => {
	it('parses the fixture and normalizes null offices to an empty array', () => {
		const parsed = GreenhouseJobsSchema.parse(greenhouseJobsFixture);

		expect(parsed.jobs).toHaveLength(5);

		const softwareEngineer = parsed.jobs.find((job) => job.id === 1004);
		expect(softwareEngineer?.offices).toEqual([]);
	});

	it('rejects a payload missing required fields', () => {
		expect(() =>
			GreenhouseJobsSchema.parse({ jobs: [{ id: 1, title: 'No URL' }] }),
		).toThrow();
	});
});
