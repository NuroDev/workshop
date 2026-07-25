import { safeFetch } from '@result/fetch';
import { Result } from 'better-result';
import { z } from 'zod';

/**
 * Greenhouse job-board token for Cloudflare.
 *
 * The public careers page at `https://www.cloudflare.com/careers/#open-roles`
 * is rendered client-side from this board's JSON feed, so we read the feed
 * directly rather than scraping the page.
 */
const GREENHOUSE_BOARD = 'cloudflare';

/**
 * `content=true` includes `departments`, `offices`, and the full listing body
 * — the fields the Trust & Safety / London filter needs.
 */
const JOBS_URL = `https://boards-api.greenhouse.io/v1/boards/${GREENHOUSE_BOARD}/jobs?content=true`;

const USER_AGENT =
	'cf-careers-announcer (Cloudflare Worker; +https://github.com/nurodev)';

/**
 * A named `{ name }` entry (departments, offices, location all share this shape)
 */
const NamedSchema = z.object({
	name: z.string(),
});

/**
 * A single Greenhouse job. We model only the fields we consume; unknown fields
 * are ignored.
 *
 * `offices` / `departments` are normalized to `[]` when absent so the filter
 * never has to null-check.
 */
const GreenhouseJobSchema = z.object({
	absolute_url: z.string(),
	departments: z
		.array(NamedSchema)
		.nullish()
		.transform((value) => value ?? []),
	id: z.number(),
	offices: z
		.array(NamedSchema)
		.nullish()
		.transform((value) => value ?? []),
	title: z.string(),
	updated_at: z.string(),
});

/**
 * The Greenhouse `/jobs` response envelope
 */
export const GreenhouseJobsSchema = z.object({
	jobs: z.array(GreenhouseJobSchema),
});

export type GreenhouseJob = z.infer<typeof GreenhouseJobSchema>;

/**
 * Fetches and validates Cloudflare's open roles from the Greenhouse API.
 *
 * Returns a {@link Result} so the caller (the workflow) can throw on error and
 * let the step retry. A schema mismatch surfaces as an error here rather than
 * silently parsing garbage downstream.
 *
 * @returns `Ok` with the validated job list, or `Err` describing the failure.
 */
export async function fetchCloudflareJobs(): Promise<
	Result<Array<GreenhouseJob>, Error>
> {
	const result = await safeFetch(JOBS_URL, {
		headers: {
			Accept: 'application/json',
			'User-Agent': USER_AGENT,
		},
		schema: GreenhouseJobsSchema,
	});
	if (result.isErr())
		return Result.err(
			new Error(`Greenhouse fetch failed: ${result.error.message}`, {
				cause: result.error,
			}),
		);

	return Result.ok(result.value.jobs);
}
