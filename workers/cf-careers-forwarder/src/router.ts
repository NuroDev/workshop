import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';

import {
	buildIgnoredResponse,
	DiscordInteractionSchema,
	IGNORE_CUSTOM_ID_PREFIX,
	INTERACTION_RESPONSE_TYPE,
	INTERACTION_TYPE,
} from '#/lib/discord.ts';
import { IGNORED_KEY, loadIds, saveIds } from '#/lib/state.ts';
import { verifyDiscordSignature } from '#/lib/verify.ts';

export const app = new Hono<{ Bindings: Env }>()
	//
	.post(
		'/interactions',
		zValidator(
			'header',
			z.object({
				'x-signature-ed25519': z.string().min(1),
				'x-signature-timestamp': z.string().min(1),
			}),
			(result, c) => {
				if (!result.success) {
					console.warn(
						'[cf-careers-forwarder] Rejected interaction: missing or malformed signature headers',
					);
					return c.json(
						{ error: 'missing or malformed signature headers' },
						401,
					);
				}
				return undefined;
			},
		),
		async (c) => {
			const {
				'x-signature-ed25519': signature,
				'x-signature-timestamp': timestamp,
			} = c.req.valid('header');
			const body = await c.req.text();

			const verified = await verifyDiscordSignature({
				body,
				publicKey: c.env.DISCORD_PUBLIC_KEY,
				signature,
				timestamp,
			});
			if (!verified) {
				console.warn(
					'[cf-careers-forwarder] Rejected interaction: signature verification failed',
					{ timestamp },
				);
				return c.json(
					{
						error: 'invalid request signature',
					},
					401,
				);
			}

			// Discord validates the endpoint by sending a PING it expects a PONG to.
			const interaction = DiscordInteractionSchema.parse(JSON.parse(body));
			if (interaction.type === INTERACTION_TYPE.PING)
				return c.json({
					type: INTERACTION_RESPONSE_TYPE.PONG,
				});

			if (interaction.type === INTERACTION_TYPE.MESSAGE_COMPONENT) {
				const customId = interaction.data?.custom_id ?? '';
				if (customId.startsWith(IGNORE_CUSTOM_ID_PREFIX)) {
					const jobId = customId.slice(IGNORE_CUSTOM_ID_PREFIX.length);

					const ignored = await loadIds(c.env.CAREERS_STATE, IGNORED_KEY);
					ignored.add(jobId);

					await saveIds(c.env.CAREERS_STATE, IGNORED_KEY, ignored);

					console.info('[cf-careers-forwarder] Job ignored by user', { jobId });

					return c.json(buildIgnoredResponse(interaction));
				}
			}

			console.warn('[cf-careers-forwarder] Unhandled interaction', {
				customId: interaction.data?.custom_id,
				type: interaction.type,
			});

			return c.json(
				{
					error: 'unhandled interaction',
				},
				400,
			);
		},
	);
