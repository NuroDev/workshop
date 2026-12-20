import { z } from 'zod';

/**
 * The variables the default configuration of `DiscordRichPresence` reads, parsed into its
 * options.
 */
export const DiscordRichPresenceEnvSchema = z
	.object({
		/**
		 * The token of the Discord bot the gateway identifies as.
		 */
		DISCORD_BOT_TOKEN: z.string().min(1),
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
	.transform(({ DISCORD_BOT_TOKEN, DISCORD_USER_IDS }) => ({
		token: DISCORD_BOT_TOKEN,
		userIds: DISCORD_USER_IDS,
	}));

/**
 * The variables the default configuration of `DiscordRichPresence` reads.
 */
export type DiscordRichPresenceEnv = z.input<typeof DiscordRichPresenceEnvSchema>;
