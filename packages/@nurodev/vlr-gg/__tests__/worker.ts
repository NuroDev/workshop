import { HttpError } from '@nurodev/workers-utils/fetch';
import { Result, TaggedError } from 'better-result';

import type { MatchListItem } from '#/types.ts';
import { ValorantWorkflowEntrypoint } from '#/workflows.ts';
import type {
	MapContext,
	MatchContext,
	TrackingEndContext,
	ValorantHookResult,
	ValorantWorkflowOptions,
} from '#/workflows.ts';

class HookError extends TaggedError('HookError')<{ message: string }> {}

export const recorder = {
	calls: new Array<{ state: unknown; text: string }>(),
	failures: new Map<string, number>(),
	logs: new Array<unknown>(),
	refusals: new Set<string>(),
	workflow: null as Workflow | null,
};

/**
 * Records each hook call. Its state is the number of calls that worked.
 */
export class TestTracker extends ValorantWorkflowEntrypoint<Cloudflare.Env, number> {
	protected override configure(): ValorantWorkflowOptions {
		return {
			logger: {
				error: (message, { error, hook, matchId }) => {
					recorder.logs.push({
						error: String(error),
						hook,
						matchId,
						message,
					});
				},
			},
			tier: 'vct',
			userAgent: 'test-app/1.0',
			workflow: recorder.workflow ?? this.env.TRACKER,
		};
	}

	protected override shouldTrack(match: MatchListItem): boolean {
		return super.shouldTrack(match) && match.id !== 666;
	}

	protected override async onMatchStart(
		context: MatchContext<number>,
	): ValorantHookResult<number> {
		return record('start', context);
	}

	protected override async onMatchDelayed(
		context: MatchContext<number>,
	): ValorantHookResult<number> {
		return record('delayed', context);
	}

	protected override async onRoundComplete(
		context: MapContext<number>,
	): ValorantHookResult<number> {
		const { team1Score, team2Score } = context.map;
		return record(
			`round ${context.map.number} ${team1Score.total}-${team2Score.total}`,
			context,
		);
	}

	protected override async onMapComplete(
		context: MapContext<number>,
	): ValorantHookResult<number> {
		return record(`map ${context.map.number}`, context);
	}

	protected override async onMatchComplete(
		context: MatchContext<number>,
	): ValorantHookResult<number> {
		return record(`complete ${context.match.status}`, context);
	}

	protected override async onTrackingEnd(
		context: TrackingEndContext<number>,
	): ValorantHookResult<number> {
		return record(`end ${context.outcome}`, context);
	}
}

/**
 * Overrides no hook.
 */
export class QuietTracker extends ValorantWorkflowEntrypoint {
	protected override configure(): ValorantWorkflowOptions {
		return {
			userAgent: 'test-app/1.0',
			workflow: this.env.QUIET_TRACKER,
		};
	}
}

function record(
	text: string,
	{ state }: MatchContext<number>,
): Result<number, HookError | HttpError> {
	recorder.calls.push({
		state,
		text,
	});

	if (recorder.refusals.has(text)) {
		return Result.err(
			new HttpError({
				response: new Response(null, {
					status: 403,
				}),
				url: 'https://example.com',
			}),
		);
	}

	const failures = recorder.failures.get(text) ?? 0;
	if (failures > 0) {
		recorder.failures.set(text, failures - 1);
		return Result.err(
			new HookError({
				message: 'The hook failed',
			}),
		);
	}

	return Result.ok((state ?? 0) + 1);
}

export default {
	fetch: () =>
		new Response(null, {
			status: 404,
		}),
} satisfies ExportedHandler;
