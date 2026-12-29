import { isPermanentHttpError } from '@nurodev/workers-utils/fetch';
import { WorkflowEntrypoint } from 'cloudflare:workers';
import type { WorkflowEvent, WorkflowStep } from 'cloudflare:workers';
import { NonRetryableError } from 'cloudflare:workflows';

import { postRole } from '#/lib/discord.ts';
import { fetchRoles } from '#/lib/roles.ts';
import { addSeenIds, readSeenIds } from '#/lib/seen.ts';

/**
 * Announces each new role in Discord, and returns the ids of the roles it announced.
 */
export class CareersForwarderWorkflow extends WorkflowEntrypoint<Env> {
	async run(
		_event: Readonly<WorkflowEvent<unknown>>,
		step: WorkflowStep,
	): Promise<Array<string>> {
		const newRoles = await step.do('find-new-roles', async () => {
			const seenIds = await readSeenIds(this.env.CAREERS_STATE);
			if (seenIds.isErr()) throw seenIds.error;

			const roles = await fetchRoles();
			if (roles.isErr()) throw roles.error;

			return roles.value.filter((role) => !seenIds.value.includes(role.id));
		});

		const announcements = await Promise.allSettled(
			newRoles.map(async (role) =>
				step.do(`announce-${role.id}`, async () => {
					const posted = await postRole({
						botToken: this.env.DISCORD_BOT_TOKEN,
						channelId: this.env.DISCORD_CAREERS_CHANNEL_ID,
						role,
					});
					if (posted.isErr()) {
						throw isPermanentHttpError(posted.error)
							? new NonRetryableError(posted.error.message)
							: posted.error;
					}

					return role.id;
				}),
			),
		);
		const announcedIds = announcements
			.filter((announcement) => announcement.status === 'fulfilled')
			.map((announcement) => announcement.value);
		const failedIds = newRoles
			.map((role) => role.id)
			.filter((id) => !announcedIds.includes(id));

		if (announcedIds.length > 0) {
			await step.do('remember-announced-roles', async () => {
				const added = await addSeenIds(this.env.CAREERS_STATE, announcedIds);
				if (added.isErr()) throw added.error;
			});
		}

		if (failedIds.length > 0) {
			await step.do('report-failed-roles', async () => {
				throw new NonRetryableError(
					`Could not announce these roles: ${failedIds.join(', ')}`,
				);
			});
		}

		return announcedIds;
	}
}
