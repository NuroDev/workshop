import { HttpError, safeFetch } from '@nurodev/workers-utils/fetch';
import type { FetchError } from '@nurodev/workers-utils/fetch';
import { Result, TaggedError } from 'better-result';

import type { BuildEvent } from '#/schemas/build-event.schema.ts';
import {
	LogPageSchema,
	PreviewSchema,
	WorkerSchema,
} from '#/schemas/cloudflare-api.schema.ts';

const API_URL = 'https://api.cloudflare.com/client/v4';
const MAX_LOG_PAGES = 20;
const READ_TIMEOUT_MS = 10_000;

/**
 * The log has more pages than the Worker reads, so its end is unknown.
 */
export class LogTooLongError extends TaggedError('LogTooLongError')<{
	message: string;
}> {
	constructor() {
		super({
			message: `The build log has more than ${MAX_LOG_PAGES} pages`,
		});
	}
}

/**
 * Fetches the URL that a build deployed to, or `null` when it has none.
 */
export async function fetchDeployedUrl(
	event: BuildEvent,
	apiToken: string,
): Promise<Result<string | null, FetchError>> {
	return event.target === 'production'
		? fetchProductionUrl(event, apiToken)
		: fetchPreviewUrl(event, apiToken);
}

/**
 * Fetches every line of the log of a build.
 */
export async function fetchLog(
	event: BuildEvent,
	apiToken: string,
): Promise<Result<Array<string>, FetchError | LogTooLongError>> {
	const logUrl = `${API_URL}/accounts/${event.accountId}/builds/builds/${event.buildUuid}/logs`;
	const log: Array<string> = [];

	let pageUrl = logUrl;
	for (let count = 0; count < MAX_LOG_PAGES; count += 1) {
		// oxlint-disable-next-line no-await-in-loop -- Each page holds the cursor of the next.
		const page = await safeFetch(pageUrl, {
			...buildReadOptions(apiToken),
			schema: LogPageSchema,
		});
		if (page.isErr()) return Result.err(page.error);

		const { cursor, lines, truncated } = page.value.result;
		log.push(...lines.map(([, text]) => text));
		if (!truncated) return Result.ok(log);

		pageUrl = `${logUrl}?cursor=${encodeURIComponent(cursor)}`;
	}

	return Result.err(new LogTooLongError());
}

async function fetchProductionUrl(
	event: BuildEvent,
	apiToken: string,
): Promise<Result<string | null, FetchError>> {
	const worker = await safeFetch(buildWorkerUrl(event), {
		...buildReadOptions(apiToken),
		schema: WorkerSchema,
	});

	return worker.map(({ result: { references, subdomain } }) => {
		const [domain] = references.domains;
		if (domain) return `https://${domain.hostname}`;

		return subdomain.enabled ? subdomain.url : null;
	});
}

async function fetchPreviewUrl(
	event: BuildEvent,
	apiToken: string,
): Promise<Result<string | null, FetchError>> {
	const preview = await safeFetch(
		`${buildWorkerUrl(event)}/previews/${encodeURIComponent(event.branch)}`,
		{
			...buildReadOptions(apiToken),
			schema: PreviewSchema,
		},
	);
	if (preview.isErr()) {
		return HttpError.is(preview.error) && preview.error.status === 404
			? Result.ok(null)
			: Result.err(preview.error);
	}

	return Result.ok(preview.value.result.urls.at(0) ?? null);
}

function buildReadOptions(apiToken: string): {
	headers: Record<string, string>;
	timeout: number;
} {
	return {
		headers: {
			Authorization: `Bearer ${apiToken}`,
		},
		timeout: READ_TIMEOUT_MS,
	};
}

function buildWorkerUrl({ accountId, workerName }: BuildEvent): string {
	return `${API_URL}/accounts/${accountId}/workers/workers/${workerName}`;
}
