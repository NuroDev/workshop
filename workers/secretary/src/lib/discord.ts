import { safeFetch } from '@result/fetch';
import { matchError } from 'better-result';
import { z } from 'zod';
import type { GreenhouseJob } from '~/lib/greenhouse';
import type { LocalEvent } from '~/lib/local-events';

const DISCORD_API = 'https://discord.com/api/v10';

/**
 * Cloudflare brand orange, used for the embed accent
 */
const CLOUDFLARE_ORANGE = 0xf6821f;

/**
 * Green accent used for local-event embeds
 */
const EVENT_GREEN = 0x57f287;

/**
 * Muted grey applied to an embed once its role has been ignored
 */
const IGNORED_GREY = 0x4f545c;

/**
 * Discord interaction request types (`InteractionType`)
 */
export const INTERACTION_TYPE = {
	MESSAGE_COMPONENT: 3,
	PING: 1,
} as const;

/**
 * Discord interaction response types (`InteractionResponseType`)
 */
export const INTERACTION_RESPONSE_TYPE = {
	PONG: 1,
	UPDATE_MESSAGE: 7,
} as const;

const COMPONENT_TYPE = {
	ACTION_ROW: 1,
	BUTTON: 2,
} as const;

const BUTTON_STYLE = {
	DANGER: 4,
	LINK: 5,
} as const;

/**
 * Prefix used to namespace the Ignore button's `custom_id` (`ignore:<jobId>`)
 */
export const IGNORE_CUSTOM_ID_PREFIX = 'ignore:';

interface DiscordEmbedField {
	inline?: boolean;
	name: string;
	value: string;
}

interface DiscordEmbed {
	color?: number;
	description?: string;
	fields?: Array<DiscordEmbedField>;
	footer?: { text: string };
	timestamp?: string;
	title?: string;
	url?: string;
}

interface DiscordButton {
	custom_id?: string;
	label: string;
	style: number;
	type: typeof COMPONENT_TYPE.BUTTON;
	url?: string;
}

interface DiscordActionRow {
	components: Array<DiscordButton>;
	type: typeof COMPONENT_TYPE.ACTION_ROW;
}

const DiscordEmbedFieldSchema = z.object({
	inline: z.boolean().optional(),
	name: z.string(),
	value: z.string(),
});

const DiscordEmbedSchema = z.object({
	color: z.number().optional(),
	description: z.string().optional(),
	fields: z.array(DiscordEmbedFieldSchema).optional(),
	footer: z.object({ text: z.string() }).optional(),
	timestamp: z.string().optional(),
	title: z.string().optional(),
	url: z.string().optional(),
});

/**
 * The interaction payload Discord POSTs to `/interactions`.
 * Only the fields we read are modelled; `type` is left as a plain number
 * (not narrowed to {@link INTERACTION_TYPE}) so interaction types this worker
 * doesn't handle still parse and fall through to the "unhandled interaction"
 * response instead of failing schema validation.
 */
export const DiscordInteractionSchema = z.object({
	data: z
		.object({
			custom_id: z.string().optional(),
		})
		.optional(),
	message: z
		.object({
			embeds: z.array(DiscordEmbedSchema).optional(),
		})
		.optional(),
	type: z.number(),
});

export type DiscordInteraction = z.infer<typeof DiscordInteractionSchema>;

/**
 * The minimal, serializable view of a role needed to render a notification
 */
interface JobNotification {
	department: string;
	id: string;
	office: string;
	title: string;
	url: string;
}

/**
 * Projects a validated Greenhouse job onto the fields a Discord notification
 * needs. Safe to return from a workflow `step.do()` (plain JSON).
 *
 * @param job - A validated Greenhouse job.
 *
 * @returns The serializable notification shape.
 */
export function toJobNotification(job: GreenhouseJob): JobNotification {
	return {
		department: job.departments.map((department) => department.name).join(', '),
		id: String(job.id),
		office: job.offices.map((office) => office.name).join(', '),
		title: job.title,
		url: job.absolute_url,
	};
}

function buildJobEmbed(job: JobNotification): DiscordEmbed {
	return {
		color: CLOUDFLARE_ORANGE,
		fields: [
			{
				inline: true,
				name: 'Department',
				value: job.department || 'Unknown',
			},
			{
				inline: true,
				name: 'Office',
				value: job.office || 'Unknown',
			},
		],
		footer: { text: 'Cloudflare Careers · Trust & Safety · London' },
		title: job.title,
		url: job.url,
	};
}

function buildJobComponents(job: JobNotification): Array<DiscordActionRow> {
	return [
		{
			components: [
				{
					label: 'Open listing',
					style: BUTTON_STYLE.LINK,
					type: COMPONENT_TYPE.BUTTON,
					url: job.url,
				},
				{
					custom_id: `${IGNORE_CUSTOM_ID_PREFIX}${job.id}`,
					label: 'Ignore',
					style: BUTTON_STYLE.DANGER,
					type: COMPONENT_TYPE.BUTTON,
				},
			],
			type: COMPONENT_TYPE.ACTION_ROW,
		},
	];
}

function buildLocalEventEmbed(event: LocalEvent): DiscordEmbed {
	const when = event.time ? `${event.date} · ${event.time}` : event.date;

	return {
		color: EVENT_GREEN,
		description: event.description,
		fields: [
			{
				name: 'When',
				value: when,
			},
			{
				name: 'Where',
				value: event.location,
			},
			...(event.price
				? [
						{
							name: 'Price',
							value: event.price,
						},
					]
				: []),
		],
		footer: { text: 'Local activities · Stotfold, Bedfordshire' },
		title: event.title,
		url: event.url,
	};
}

async function sendDiscordMessage(
	env: Env,
	channelId: string,
	body: Record<string, unknown>,
): Promise<void> {
	const result = await safeFetch(`${DISCORD_API}/channels/${channelId}/messages`, {
		body: JSON.stringify(body),
		headers: {
			Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
			'Content-Type': 'application/json',
		},
		method: 'POST',
	});

	if (result.isErr()) {
		const message = matchError(result.error, {
			HttpError: (e) => `Discord message failed: ${e.status} ${e.statusText}`,
			NetworkError: (e) => `Discord request failed: ${e.message}`,
		});
		console.error(`[secretary] ${message}`);
	}
}

/**
 * Posts a new-role notification to the configured channel as the bot, with an
 * `Open listing` link button and an `Ignore` button.
 *
 * Failures are logged, not thrown: a single Discord hiccup should not fail the
 * whole workflow step (and re-running would double-post the other roles).
 *
 * @param env - Worker bindings (`DISCORD_BOT_TOKEN`, `DISCORD_CAREERS_CHANNEL_ID`).
 * @param job - The role to announce.
 */
export async function postJobMessage(env: Env, job: JobNotification): Promise<void> {
	await sendDiscordMessage(env, env.DISCORD_CAREERS_CHANNEL_ID, {
		components: buildJobComponents(job),
		embeds: [buildJobEmbed(job)],
	});
}

/**
 * Posts one weekly digest containing up to ten verified local activities.
 *
 * @param env - Worker bindings for the Discord bot and events channel.
 * @param events - New local events to announce.
 */
export async function postLocalEventsMessage(
	env: Env,
	events: Array<LocalEvent>,
): Promise<void> {
	await sendDiscordMessage(env, env.DISCORD_EVENTS_CHANNEL_ID, {
		content: 'Things happening near Stotfold in the next two weeks:',
		embeds: events.map(buildLocalEventEmbed),
	});
}

/**
 * Builds the `UPDATE_MESSAGE` response for an ignored role: the original embed
 * is greyed and marked, and the buttons are removed so it cannot be re-clicked.
 *
 * @param interaction - The component interaction Discord sent.
 *
 * @returns The interaction response body to return to Discord.
 */
export function buildIgnoredResponse(interaction: DiscordInteraction): {
	data: {
		components: Array<DiscordActionRow>;
		embeds: Array<DiscordEmbed>;
	};
	type: typeof INTERACTION_RESPONSE_TYPE.UPDATE_MESSAGE;
} {
	const original = interaction.message?.embeds?.[0];

	return {
		data: {
			components: [],
			embeds: [
				{
					...original,
					color: IGNORED_GREY,
					footer: {
						text: 'Ignored — will not be shown again',
					},
					title: `🚫 ${original?.title ?? 'Role'}`,
				},
			],
		},
		type: INTERACTION_RESPONSE_TYPE.UPDATE_MESSAGE,
	};
}
