import { safeFetch } from '@nurodev/workers-utils/fetch';
import type { HttpError, NetworkError, TimeoutError } from '@nurodev/workers-utils/fetch';
import type { Result } from 'better-result';
import type {
	APIInteractionResponseUpdateMessage,
	RESTPostAPIChannelMessageJSONBody,
	RouteBases,
} from 'discord-api-types/v10';

import {
	ButtonStyle,
	ComponentType,
	InteractionResponseType,
} from '#/lib/discord-enums.ts';
import type { Role } from '#/lib/roles.ts';
import { IGNORE_ID_PREFIX } from '#/schemas/interaction.schema.ts';
import type { RoleEmbed } from '#/schemas/interaction.schema.ts';

const API_URL = 'https://discord.com/api/v10' satisfies typeof RouteBases.api;
const CLOUDFLARE_ORANGE = 0xf6821f;
const IGNORED_GREY = 0x4f545c;
const POST_TIMEOUT_MS = 10_000;

/**
 * Posts a role to a channel.
 */
export async function postRole(options: {
	botToken: string;
	channelId: string;
	role: Role;
}): Promise<Result<Response, HttpError | NetworkError | TimeoutError>> {
	const { botToken, channelId, role } = options;

	return safeFetch(`${API_URL}/channels/${channelId}/messages`, {
		body: JSON.stringify(buildMessage(role)),
		headers: {
			Authorization: `Bot ${botToken}`,
			'Content-Type': 'application/json',
		},
		method: 'POST',
		timeout: POST_TIMEOUT_MS,
	});
}

/**
 * Builds the response to an Ignore click.
 */
export function buildIgnoredResponse(
	embed: RoleEmbed,
): APIInteractionResponseUpdateMessage {
	return {
		data: {
			components: [],
			embeds: [
				{
					...embed,
					color: IGNORED_GREY,
					footer: {
						text: 'Ignored',
					},
					title: `🚫 ${embed.title}`,
				},
			],
		},
		type: InteractionResponseType.UpdateMessage,
	};
}

function buildMessage(role: Role): RESTPostAPIChannelMessageJSONBody {
	return {
		components: [
			{
				components: [
					{
						label: 'Open listing',
						style: ButtonStyle.Link,
						type: ComponentType.Button,
						url: role.url,
					},
					{
						custom_id: `${IGNORE_ID_PREFIX}${role.id}`,
						label: 'Ignore',
						style: ButtonStyle.Danger,
						type: ComponentType.Button,
					},
				],
				type: ComponentType.ActionRow,
			},
		],
		embeds: [
			{
				color: CLOUDFLARE_ORANGE,
				fields: [
					{
						inline: true,
						name: 'Department',
						value: role.department,
					},
					{
						inline: true,
						name: 'Office',
						value: role.offices.join(', '),
					},
				],
				footer: {
					text: 'Cloudflare Careers · Trust & Safety · London',
				},
				title: role.title,
				url: role.url,
			},
		],
		// A retry after a lost response returns the first message instead of posting a second.
		enforce_nonce: true,
		nonce: role.id,
	};
}
