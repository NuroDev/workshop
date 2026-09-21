import * as v from 'valibot';

import type { Action, FactoryEvent } from './contracts';
import { EventSchema } from './schemas/contracts';
import type { WebhookSchema } from './schemas/webhook';

/** Accept only an exact command, never quoted or embedded mentions. */
export function parseCommand(body: string, botLogin: string): Action | null {
	const mention = botLogin
		.replace(/\[bot\]$/, '')
		.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const match = new RegExp(
		`^@${mention}(?:\\[bot\\])?\\s+(classify|reproduce|preview)\\s*$`,
		'i',
	).exec(body.trim());
	return (match?.[1]?.toLowerCase() as Action | undefined) ?? null;
}

/** Reduce subscribed events to trusted routing facts; ignore bot and edit loops. */
export function parseEvent(
	payload: v.InferOutput<typeof WebhookSchema>,
	headers: { delivery: string; event: string; botLogin: string; origin: string },
): FactoryEvent | null {
	if (!['issues', 'issue_comment', 'pull_request'].includes(headers.event)) return null;

	const item = payload.issue ?? payload.pull_request;
	if (!item) return null;

	let action: Action;
	let actor: string | null = null;
	if (headers.event === 'issue_comment') {
		if (
			payload.action !== 'created' ||
			!payload.comment ||
			payload.comment.user.type === 'Bot' ||
			item.pull_request
		)
			return null;

		const command = parseCommand(payload.comment.body, headers.botLogin);
		if (!command) return null;

		action = command;
		actor = payload.comment.user.login;
	} else {
		if (!['opened', 'edited', 'reopened', 'synchronize'].includes(payload.action))
			return null;
		action = headers.event === 'pull_request' ? 'review' : 'classify';
	}

	return v.parse(EventSchema, {
		action,
		actor,
		delivery: headers.delivery,
		installationId: payload.installation.id,
		number: item.number,
		origin: headers.origin,
		owner: payload.repository.owner.login,
		repo: payload.repository.name,
		repositoryId: payload.repository.id,
	});
}
