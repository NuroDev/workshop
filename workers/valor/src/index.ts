import { scheduled } from '~/scheduled';
import { defineMatchTracker } from '~/utils/match-tracker';

export const MatchTrackerWorkflow = defineMatchTracker({
	hooks: {
		onComplete: async (match) => {
			console.log(`Match ${match.id} has completed`);
		},
		onDelayed: async (match) => {
			console.log(`Match ${match.id} has been delayed`);
		},
		onRoundUpdate: async (match, round) => {
			console.log(
				`Match ${match.id} — map ${round.mapNumber} round ${round.roundNumber} (${round.totalRounds} total)`,
			);
		},
		onStart: async (match) => {
			console.log(`Match ${match.id} has started`);
		},
	},
	interval: 10 * 1000,
});

export default {
	scheduled: scheduled.scheduled,
} satisfies ExportedHandler<Env>;
