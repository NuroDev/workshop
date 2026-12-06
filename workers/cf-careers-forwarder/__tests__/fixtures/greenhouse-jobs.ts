/**
 * A trimmed Greenhouse `/jobs?content=true` response covering each filter
 * branch. `matchesTrustSafetyLondon` should accept ids 1001 and 1005 only.
 */
export const greenhouseJobsFixture = {
	jobs: [
		{
			// Trust & Safety + London: MATCH
			absolute_url: 'https://boards.greenhouse.io/cloudflare/jobs/1001',
			departments: [{ name: 'Legal, Policy, Trust & Safety' }],
			id: 1001,
			offices: [{ name: 'London, United Kingdom' }, { name: 'Washington, DC' }],
			title: 'Litigation Counsel',
			updated_at: '2026-06-19T14:39:05-04:00',
		},
		{
			// Trust & Safety but no London office: no match
			absolute_url: 'https://boards.greenhouse.io/cloudflare/jobs/1002',
			departments: [{ name: 'Legal, Policy, Trust & Safety' }],
			id: 1002,
			offices: [{ name: 'Austin, TX' }],
			title: 'Product Counsel',
			updated_at: '2026-06-18T10:00:00-04:00',
		},
		{
			// London but not Trust & Safety: no match
			absolute_url: 'https://boards.greenhouse.io/cloudflare/jobs/1003',
			departments: [{ name: 'Field Sales' }],
			id: 1003,
			offices: [{ name: 'London, United Kingdom' }],
			title: 'Account Executive, UKI',
			updated_at: '2026-06-17T09:00:00-04:00',
		},
		{
			// Neither: no match. Also exercises null offices, which the transform maps to [].
			absolute_url: 'https://boards.greenhouse.io/cloudflare/jobs/1004',
			departments: [{ name: 'Engineering' }],
			id: 1004,
			offices: null,
			title: 'Software Engineer',
			updated_at: '2026-06-16T09:00:00-04:00',
		},
		{
			// "Trust and Safety" (word form) + "London, UK": MATCH via normalization
			absolute_url: 'https://boards.greenhouse.io/cloudflare/jobs/1005',
			departments: [{ name: 'Trust and Safety' }],
			id: 1005,
			offices: [{ name: 'London, UK' }],
			title: 'Trust & Safety Analyst',
			updated_at: '2026-06-20T09:00:00-04:00',
		},
	],
};
