import type { Match, MatchMap } from '@nurodev/vlr-gg/parser';
import { ValorantWorkflowEntrypoint } from '@nurodev/vlr-gg/workflows';
import type {
	MapContext,
	MatchContext,
	TrackingEndContext,
	ValorantHookResult,
	ValorantWorkflowOptions,
} from '@nurodev/vlr-gg/workflows';
import type { APIContainerComponent } from 'discord-api-types/v10';

import { DiscordForum } from '#/lib/discord.ts';
import {
	buildFinalScoreboardMessage,
	buildMapMessage,
	buildResultMessage,
	buildScoreboardMessage,
	buildStartMessage,
} from '#/lib/messages.ts';
import { buildThreadName, listThreadTags } from '#/lib/thread.ts';
import { logger } from '#/logger.ts';

interface ThreadState {
	isFirstMessageScoreboard: boolean;
	threadId: string;
}

/**
 * Follows each VCT match in a thread of its own in a Discord forum.
 */
export class ValorWorkflow extends ValorantWorkflowEntrypoint<Env, ThreadState> {
	readonly #forum = new DiscordForum({
		botToken: this.env.DISCORD_BOT_TOKEN,
		channelId: this.env.DISCORD_CHANNEL_ID,
	});

	protected override configure(): ValorantWorkflowOptions {
		return {
			logger: logger.workflow,
			tier: 'vct',
			userAgent: 'Mozilla/5.0 (compatible; valor/1.0; +https://github.com/NuroDev)',
			workflow: this.env.VALOR,
		};
	}

	protected override async onMatchStart({
		match,
	}: MatchContext<ThreadState>): ValorantHookResult<ThreadState> {
		return this.#createThread(match, buildStartMessage(match), {
			isStart: true,
		});
	}

	protected override async onRoundComplete({
		map,
		match,
		state,
	}: MapContext<ThreadState>): ValorantHookResult<ThreadState> {
		if (!state?.isFirstMessageScoreboard) return;

		await this.#tryUpdateScoreboard(
			state.threadId,
			match,
			buildScoreboardMessage(match, map),
		);
	}

	protected override async onMapComplete({
		map,
		match,
		state,
	}: MapContext<ThreadState>): ValorantHookResult<ThreadState> {
		if (isDecidingMap(match, map)) return;

		return this.#postOrCreateThread(match, state, {
			message: buildMapMessage(match, map),
			nonce: `${match.id}-map-${map.number}`,
		});
	}

	protected override async onMatchComplete({
		match,
		state,
	}: MatchContext<ThreadState>): ValorantHookResult<ThreadState> {
		return this.#postOrCreateThread(match, state, {
			message: buildResultMessage(match),
			nonce: `${match.id}-result`,
		});
	}

	protected override async onTrackingEnd({
		match,
		outcome,
		state,
	}: TrackingEndContext<ThreadState>): ValorantHookResult<ThreadState> {
		if (state === null) return;

		if (state.isFirstMessageScoreboard) {
			await this.#tryUpdateScoreboard(
				state.threadId,
				match,
				buildFinalScoreboardMessage(match, outcome),
			);
		}

		const archived = await this.#forum.archiveThread(
			state.threadId,
			listThreadTags(match, outcome === 'unresolved' ? null : outcome),
		);
		return archived.map(() => state);
	}

	async #tryUpdateScoreboard(
		threadId: string,
		match: Match,
		message: APIContainerComponent,
	): Promise<void> {
		const edited = await this.#forum.editFirstMessage(threadId, message);
		if (edited.isErr()) {
			logger.workflow.warn('Could not update the scoreboard of match {matchId}', {
				error: edited.error,
				matchId: match.id,
			});
		}
	}

	async #postOrCreateThread(
		match: Match,
		state: ThreadState | null,
		{ message, nonce }: { message: APIContainerComponent; nonce: string },
	): ValorantHookResult<ThreadState> {
		if (state === null) {
			return this.#createThread(match, message, {
				isStart: false,
			});
		}

		const posted = await this.#forum.postMessage(state.threadId, message, nonce);
		return posted.map(() => state);
	}

	async #createThread(
		match: Match,
		message: APIContainerComponent,
		{ isStart }: { isStart: boolean },
	): ValorantHookResult<ThreadState> {
		const threadId = await this.#forum.createThread({
			message,
			name: buildThreadName(match),
			ping: isStart,
			tags: listThreadTags(match, match.status),
		});
		return threadId.map((id) => ({
			isFirstMessageScoreboard: isStart,
			threadId: id,
		}));
	}
}

function isDecidingMap(match: Match, map: MatchMap): boolean {
	if (match.status !== 'live') return true;
	if (match.bestOf === null) return false;

	const margins = match.maps
		.filter(({ number }) => number <= map.number)
		.map(
			({ team1Score, team2Score }) =>
				(team1Score.total ?? 0) - (team2Score.total ?? 0),
		);
	const team1Wins = margins.filter((margin) => margin > 0).length;
	const team2Wins = margins.filter((margin) => margin < 0).length;
	return Math.max(team1Wins, team2Wins) > match.bestOf / 2;
}
