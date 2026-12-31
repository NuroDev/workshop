import { TaggedError } from 'better-result';
import type { Result } from 'better-result';

import { HttpError, isPermanentHttpError, safeFetch } from '#/fetch.ts';
import type { NetworkError, TimeoutError } from '#/fetch.ts';

const POST_TIMEOUT_MS = 10_000;

/**
 * Discord did not accept an embed. It leaves out the URL of the webhook, which holds a
 * secret, so it is safe to log.
 */
export class DiscordPostError extends TaggedError('DiscordPostError')<{
	isPermanent: boolean;
	message: string;
}> {
	constructor(args: { cause: HttpError | NetworkError | TimeoutError; title: string }) {
		const { cause, title } = args;
		const reason = HttpError.is(cause) ? `HTTP ${cause.status}` : cause._tag;
		super({
			isPermanent: isPermanentHttpError(cause),
			message: `Discord did not accept "${title}": ${reason}`,
		});
	}
}

/**
 * Posts an embed to a Discord webhook. The error names the embed by its title.
 */
export async function postEmbed(
	webhookUrl: string,
	embed: { title: string },
): Promise<Result<Response, DiscordPostError>> {
	// Without `wait`, Discord reports success for a message that it did not save.
	const posted = await safeFetch(`${webhookUrl}?wait=true`, {
		body: JSON.stringify({
			embeds: [embed],
		}),
		headers: {
			'Content-Type': 'application/json',
		},
		method: 'POST',
		timeout: POST_TIMEOUT_MS,
	});

	return posted.mapError(
		(cause) =>
			new DiscordPostError({
				cause,
				title: embed.title,
			}),
	);
}
