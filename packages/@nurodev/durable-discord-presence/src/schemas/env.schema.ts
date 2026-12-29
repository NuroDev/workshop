import * as z from 'zod';

export const DurableDiscordPresenceEnvSchema = z
	.object({
		/**
		 * The token of the Discord bot the gateway identifies as.
		 */
		DISCORD_BOT_TOKEN: z.string().min(1),
		/**
		 * `'false'` to serve stored presences without a gateway session. Defaults to
		 * `'true'`.
		 */
		DISCORD_GATEWAY_ENABLED: z
			.enum(['true', 'false'])
			.default('true')
			.transform((value) => value === 'true'),
		/**
		 * Comma-separated Discord user IDs to track.
		 */
		DISCORD_USER_IDS: z
			.string()
			.transform((value) =>
				value
					.split(',')
					.map((id) => id.trim())
					.filter((id) => id !== ''),
			)
			.pipe(z.array(z.string()).min(1)),
	})
	.transform(({ DISCORD_BOT_TOKEN, DISCORD_GATEWAY_ENABLED, DISCORD_USER_IDS }) => ({
		gatewayEnabled: DISCORD_GATEWAY_ENABLED,
		token: DISCORD_BOT_TOKEN,
		userIds: DISCORD_USER_IDS,
	}));

export type DurableDiscordPresenceEnv = z.input<typeof DurableDiscordPresenceEnvSchema>;
