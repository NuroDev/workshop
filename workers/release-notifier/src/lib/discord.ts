import { HttpError, isPermanentHttpError, safeFetch } from '@nurodev/workers-utils/fetch';
import type { NetworkError, TimeoutError } from '@nurodev/workers-utils/fetch';
import { TaggedError } from 'better-result';
import type { Result } from 'better-result';
import type {
	APIEmbed,
	RESTPostAPIWebhookWithTokenJSONBody,
} from 'discord-api-types/v10';

import type { Announcement } from '#/lib/plan.ts';

const PACKAGE_URL = 'https://www.npmjs.com/package';
const POST_TIMEOUT_MS = 10_000;

const COLORS = {
	rejected: 0xed4245,
	released: 0x57f287,
	staged: 0xfee75c,
} satisfies Record<Announcement['event'], number>;

type ReleaseEmbed = APIEmbed & { title: string };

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
 * Posts an embed to a webhook.
 */
export async function postEmbed(
	webhookUrl: string,
	embed: ReleaseEmbed,
): Promise<Result<Response, DiscordPostError>> {
	// Without `wait`, Discord reports success for a message that it did not save.
	const posted = await safeFetch(`${webhookUrl}?wait=true`, {
		body: JSON.stringify({
			embeds: [embed],
		} satisfies RESTPostAPIWebhookWithTokenJSONBody),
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

/**
 * Builds the embed that announces a release.
 */
export function buildEmbed({ event, release }: Announcement): ReleaseEmbed {
	const { actor, packageName, tag, version } = release;
	const packageUrl = `${PACKAGE_URL}/${packageName}`;

	return {
		color: COLORS[event],
		fields: [
			{
				inline: true,
				name: 'Tag',
				value: `\`${tag}\``,
			},
			{
				inline: true,
				name: 'Staged by',
				value: actor,
			},
			...(event === 'staged' ? buildCommandFields(release.id) : []),
		],
		title: buildTitle({
			event,
			release,
		}),
		url: event === 'released' ? `${packageUrl}/v/${version}` : packageUrl,
	};
}

/**
 * Names an announcement, such as `@nurodev/vlr-gg 1.2.0 staged`.
 */
export function buildTitle({
	event,
	release,
}: Pick<Announcement, 'event' | 'release'>): string {
	return `${release.packageName} ${release.version} ${event}`;
}

function buildCommandFields(id: string): NonNullable<APIEmbed['fields']> {
	return [
		{
			name: 'Approve',
			value: `\`\`\`\nnpm stage approve ${id}\n\`\`\``,
		},
		{
			name: 'Reject',
			value: `\`\`\`\nnpm stage reject ${id}\n\`\`\``,
		},
	];
}
