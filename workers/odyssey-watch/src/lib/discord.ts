import { safeFetch } from '@result/fetch';
import { matchError, Result } from 'better-result';
import { ARTICLE_URL, type Performance } from '~/lib/tnew';

/**
 * BFI IMAX brand purple, used for the embed accent
 */
const BFI_PURPLE = 0x2e1a6e;

/**
 * Discord caps an embed description at 4096 characters. Announcing every one of
 * the run's ~145 performances would blow past that, so the list is capped and
 * the remainder is summarised on a final line.
 */
const MAX_LISTED = 20;

/**
 * Discord's embed title limit. The title carries the film name, which upstream
 * is the `description` column (verified as `"The Odyssey"`, not a synopsis) — so
 * this should never bind. It is enforced anyway because overshooting means a
 * `400` from Discord, which fails the notify step and therefore the whole run,
 * every hour, over a cosmetic field.
 */
const MAX_TITLE = 256;

interface DiscordEmbed {
	color?: number;
	description?: string;
	footer?: { text: string };
	title?: string;
	url?: string;
}

/**
 * Renders one performance as a description line: when it is, how many seats are
 * left, and a direct link into the buy flow.
 */
function formatPerformance(performance: Performance): string {
	const seats =
		performance.availableSeats === 1
			? '1 seat'
			: `${performance.availableSeats} seats`;

	return `**${performance.startDate}** — ${seats} · [Book](${performance.bookingUrl})`;
}

function buildAvailabilityEmbed(performances: Array<Performance>): DiscordEmbed {
	const listed = performances.slice(0, MAX_LISTED).map(formatPerformance);
	const overflow = performances.length - listed.length;
	if (overflow > 0) listed.push(`…and ${overflow} more screening(s)`);

	const title = `🎟️ ${performances[0]!.title} — seats available`;

	return {
		color: BFI_PURPLE,
		description: listed.join('\n'),
		footer: { text: 'BFI IMAX · Waterloo' },
		title: title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1)}…` : title,
		url: ARTICLE_URL,
	};
}

/**
 * Announces newly bookable screenings to the configured Discord webhook.
 *
 * `DISCORD_MENTION` is prefixed to the message content so the notification
 * actually pings; `allowed_mentions` is set explicitly rather than relying on
 * Discord's default, because a silently unparsed mention would defeat the point
 * of the watcher. The content is entirely worker-authored, so there is no
 * user-supplied text that could smuggle in an unintended ping.
 *
 * Returns a {@link Result} rather than swallowing failures: the caller lets the
 * workflow step retry, and leaves state unwritten if it never lands, so the next
 * run re-detects the same seats. A duplicate ping is a far better failure than a
 * missed one.
 *
 * @param env - Worker bindings (`DISCORD_MENTION`, `DISCORD_WEBHOOK_URL`).
 * @param performances - The screenings to announce; must not be empty.
 *
 * @returns `Ok` once Discord has accepted the message, or `Err` describing the
 *   failure.
 */
export async function postAvailabilityMessage(
	env: Env,
	performances: Array<Performance>,
): Promise<Result<void, Error>> {
	const plural =
		performances.length === 1 ? 'a screening' : `${performances.length} screenings`;

	const result = await safeFetch(env.DISCORD_WEBHOOK_URL, {
		body: JSON.stringify({
			allowed_mentions: { parse: ['everyone', 'roles', 'users'] },
			content: `${env.DISCORD_MENTION} Tickets just opened up for ${plural} of ${performances[0]!.title} at BFI IMAX`,
			embeds: [buildAvailabilityEmbed(performances)],
		}),
		headers: {
			'Content-Type': 'application/json',
		},
		method: 'POST',
	});

	if (result.isErr())
		return Result.err(
			new Error(
				matchError(result.error, {
					HttpError: (e) =>
						`Discord webhook rejected: ${e.status} ${e.statusText}`,
					NetworkError: (e) => `Discord webhook unreachable: ${e.message}`,
				}),
				{ cause: result.error },
			),
		);

	return Result.ok();
}
