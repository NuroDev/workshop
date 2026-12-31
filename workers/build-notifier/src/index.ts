import { postEmbed } from '@nurodev/workers-utils/discord';
import { QueueController } from '@nurodev/workers-utils/queues';
import type { QueueBody, QueueHandlerResult } from '@nurodev/workers-utils/queues';

import { fetchDeployedUrl, fetchLog } from '#/lib/cloudflare.ts';
import { buildEmbed } from '#/lib/discord.ts';
import type { Outcome } from '#/lib/discord.ts';
import { logger } from '#/logger.ts';
import { BuildEventSchema } from '#/schemas/build-event.schema.ts';
import type { BuildEvent } from '#/schemas/build-event.schema.ts';

const buildEvents = new QueueController(null, {
	logger,
})
	.handler('cf.workersBuilds.worker.build.canceled', announceBuild)
	.handler('cf.workersBuilds.worker.build.failed', announceBuild)
	.handler('cf.workersBuilds.worker.build.succeeded', announceBuild);

export default {
	queue: buildEvents.queue,
} satisfies ExportedHandler<Env, QueueBody>;

async function announceBuild({
	env,
	message,
}: {
	env: Env;
	message: Message<QueueBody>;
}): Promise<QueueHandlerResult> {
	const event = BuildEventSchema.safeParse(message.body);
	if (!event.success) {
		logger.error('Unsupported build event', {
			error: event.error,
			messageId: message.id,
		});
		return;
	}

	const outcome = await readOutcome(event.data, env.BUILDS_API_TOKEN);
	const embed = buildEmbed(event.data, outcome);
	return postEmbed(env.DISCORD_WEBHOOK_URL, embed);
}

async function readOutcome(event: BuildEvent, apiToken: string): Promise<Outcome> {
	const { buildUuid, status } = event;
	if (status === 'cancelled') {
		return {
			status,
		};
	}

	if (status === 'failed') {
		const log = await fetchLog(event, apiToken);
		return {
			log: log.match({
				err: (error) => {
					logger.warn('Could not read the log of build {buildUuid}', {
						buildUuid,
						error,
					});
					return null;
				},
				ok: (lines) => lines,
			}),
			status,
		};
	}

	const url = await fetchDeployedUrl(event, apiToken);
	return {
		status,
		url: url.match({
			err: (error) => {
				logger.warn('Could not read the URL of build {buildUuid}', {
					buildUuid,
					error,
				});
				return null;
			},
			ok: (deployedUrl) => deployedUrl,
		}),
	};
}
