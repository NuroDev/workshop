import { safeJsonParse } from '@nurodev/workers-utils/json';
import type { APIInteractionResponsePong } from 'discord-api-types/v10';
import { Hono } from 'hono';

import { InteractionResponseType, InteractionType } from '#/lib/discord-enums.ts';
import { buildIgnoredResponse } from '#/lib/discord.ts';
import { verifySignature } from '#/lib/signature.ts';
import { logger } from '#/logger.ts';
import { InteractionSchema } from '#/schemas/interaction.schema.ts';

export const app = new Hono<{ Bindings: Env }>().post('/interactions', async (c) => {
	const body = await c.req.text();
	const isFromDiscord = await verifySignature({
		body,
		publicKey: c.env.DISCORD_PUBLIC_KEY,
		signature: c.req.header('X-Signature-Ed25519') ?? '',
		timestamp: c.req.header('X-Signature-Timestamp') ?? '',
	});
	if (!isFromDiscord) {
		return c.json(
			{
				error: 'Invalid request signature',
			},
			401,
		);
	}

	const interaction = safeJsonParse(body, InteractionSchema);
	if (interaction.isErr()) {
		logger.router.warn('Unsupported interaction', {
			error: interaction.error,
		});
		return c.json(
			{
				error: 'Unsupported interaction',
			},
			400,
		);
	}

	if (interaction.value.type === InteractionType.Ping) {
		return c.json<APIInteractionResponsePong>({
			type: InteractionResponseType.Pong,
		});
	}

	return c.json(buildIgnoredResponse(interaction.value.message.embeds[0]));
});
