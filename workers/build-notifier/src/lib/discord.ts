import type { APIEmbed } from 'discord-api-types/v10';

import type { BuildEvent } from '#/schemas/build-event.schema.ts';

const FIELD_VALUE_LIMIT = 1_024;
const LOG_CHARACTER_LIMIT = 1_500;
const LOG_LINE_LIMIT = 15;
const TITLE_LIMIT = 256;

const STYLES = {
	cancelled: {
		color: 0x95a5a6,
		preview: 'build cancelled',
		production: 'build cancelled',
	},
	failed: {
		color: 0xed4245,
		preview: 'build failed',
		production: 'build failed',
	},
	succeeded: {
		color: 0x57f287,
		preview: 'preview deployed',
		production: 'deployed',
	},
} satisfies Record<
	BuildEvent['status'],
	Record<BuildEvent['target'], string> & { color: number }
>;

export type Outcome =
	| { log: Array<string> | null; status: 'failed' }
	| { status: 'cancelled' }
	| { status: 'succeeded'; url: string | null };

type BuildEmbed = APIEmbed & { title: string };

/**
 * Builds the embed that announces a finished build.
 */
export function buildEmbed(event: BuildEvent, outcome: Outcome): BuildEmbed {
	const style = STYLES[outcome.status];
	const dashboardUrl = buildDashboardUrl(event);
	const deployedUrl = outcome.status === 'succeeded' ? outcome.url : null;

	return {
		color: style.color,
		description:
			outcome.status === 'failed' && outcome.log !== null
				? buildLogBlock(outcome.log)
				: undefined,
		fields: [
			{
				inline: true,
				name: 'Branch',
				value: `\`${event.branch}\``,
			},
			{
				inline: false,
				name: 'Commit',
				value: buildCommit(event),
			},
			...buildDurationFields(event),
			{
				inline: true,
				name: 'Build',
				value: `[View build](${dashboardUrl})`,
			},
		],
		title: truncate(`${event.workerName} ${style[event.target]}`, TITLE_LIMIT),
		url: deployedUrl ?? dashboardUrl,
	};
}

function buildCommit(event: BuildEvent): string {
	const { commitHash, commitMessage, providerAccountName, repoName } = event;
	const url = `https://github.com/${providerAccountName}/${repoName}/commit/${commitHash}`;
	const subject = commitMessage.replace(/\n.*$/su, '');

	return truncate(
		`[\`${commitHash.slice(0, 7)}\`](${url}) ${subject}`.trim(),
		FIELD_VALUE_LIMIT,
	);
}

function buildDashboardUrl(event: BuildEvent): string {
	const { accountId, branch, buildUuid, target, workerName } = event;
	const worker = `https://dash.cloudflare.com/${accountId}/workers/services/view/${workerName}/production`;

	return target === 'production'
		? `${worker}/builds/${buildUuid}`
		: `${worker}/previews/${encodeURIComponent(branch)}/builds/${buildUuid}`;
}

function buildDurationFields(event: BuildEvent): NonNullable<APIEmbed['fields']> {
	const { runningAt, stoppedAt } = event;
	if (!runningAt || !stoppedAt) return [];

	const seconds = Math.round((Date.parse(stoppedAt) - Date.parse(runningAt)) / 1_000);
	return [
		{
			inline: true,
			name: 'Duration',
			value: `${Math.floor(seconds / 60)}m ${seconds % 60}s`,
		},
	];
}

function buildLogBlock(log: Array<string>): string | undefined {
	const tail = log
		.filter((line) => line.trim() !== '')
		.slice(-LOG_LINE_LIMIT)
		.join('\n')
		// A zero-width space between all adjacent backticks, so that they cannot close the block.
		.replaceAll(/`(?=`)/gu, '`\u200B')
		.slice(-LOG_CHARACTER_LIMIT)
		.toWellFormed();

	return tail === '' ? undefined : `\`\`\`\n${tail}\n\`\`\``;
}

function truncate(text: string, limit: number): string {
	return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}
