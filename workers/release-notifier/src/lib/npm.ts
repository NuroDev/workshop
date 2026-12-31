import { safeFetch } from '@nurodev/workers-utils/fetch';
import type {
	FetchError,
	HttpError,
	NetworkError,
	TimeoutError,
} from '@nurodev/workers-utils/fetch';
import { Result, TaggedError } from 'better-result';

import { StagedPageSchema } from '#/schemas/staged-release.schema.ts';
import type { StagedRelease } from '#/schemas/staged-release.schema.ts';

const PAGE_SIZE = 100;
const READ_TIMEOUT_MS = 10_000;
const REGISTRY_URL = 'https://registry.npmjs.org';

/**
 * Npm listed fewer staged versions than it counted. Reading the list as complete would
 * announce the versions that it left out as rejected.
 */
export class IncompleteListError extends TaggedError('IncompleteListError')<{
	message: string;
}> {
	constructor(args: { listed: number; total: number }) {
		super({
			message: `npm listed ${args.listed} of ${args.total} staged versions`,
		});
	}
}

/**
 * Fetches every staged version that the token can see.
 */
export async function fetchStagedReleases(
	token: string,
): Promise<Result<Array<StagedRelease>, FetchError | IncompleteListError>> {
	const staged: Array<StagedRelease> = [];

	for (let page = 0; ; page += 1) {
		// oxlint-disable-next-line no-await-in-loop -- Each page says whether another one follows.
		const read = await safeFetch(
			`${REGISTRY_URL}/-/stage?page=${page}&perPage=${PAGE_SIZE}`,
			{
				headers: {
					Authorization: `Bearer ${token}`,
				},
				schema: StagedPageSchema,
				timeout: READ_TIMEOUT_MS,
			},
		);
		if (read.isErr()) return Result.err(read.error);

		const { items, total } = read.value;
		staged.push(...items);
		if (staged.length >= total) return Result.ok(staged);

		if (items.length === 0) {
			return Result.err(
				new IncompleteListError({
					listed: staged.length,
					total,
				}),
			);
		}
	}
}

/**
 * Checks whether anyone can install a version.
 */
export async function fetchIsPublic(
	release: StagedRelease,
): Promise<Result<boolean, HttpError | NetworkError | TimeoutError>> {
	const response = await safeFetch(
		`${REGISTRY_URL}/${release.packageName}/${release.version}`,
		{
			acceptStatus: (status) => status === 200 || status === 404,
			method: 'HEAD',
			timeout: READ_TIMEOUT_MS,
		},
	);

	return response.map(({ status }) => status === 200);
}
