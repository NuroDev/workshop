import { env } from 'cloudflare:workers';
import { scheduled } from '~/scheduled';
import {
	buildMatchCompleteEmbed,
	buildMatchStartEmbed,
	sendDiscordEmbed,
} from '~/utils/discord';
import { defineMatchTracker } from '~/utils/match-tracker';

export const MatchTrackerWorkflow = defineMatchTracker({
	hooks: {
		onComplete: async (match) => {
			const embed = buildMatchCompleteEmbed(match);
			await sendDiscordEmbed(env.DISCORD_WEBHOOK_URL, embed);
		},
		onStart: async (match) => {
			const embed = buildMatchStartEmbed(match);
			await sendDiscordEmbed(env.DISCORD_WEBHOOK_URL, embed, { pingHere: true });
		},
	},
});

export default {
	scheduled: scheduled.scheduled,
} satisfies ExportedHandler<Env>;
