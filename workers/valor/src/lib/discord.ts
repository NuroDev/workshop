import { safeFetch } from '@nurodev/workers-utils/fetch';
import type { FetchError } from '@nurodev/workers-utils/fetch';
import { Result } from 'better-result';
import type {
	APIContainerComponent,
	APITextDisplayComponent,
	RESTPatchAPIChannelJSONBody,
	RESTPatchAPIChannelMessageJSONBody,
	RESTPostAPIChannelMessageJSONBody,
	RESTPostAPIGuildForumThreadsJSONBody,
	RouteBases,
} from 'discord-api-types/v10';

import {
	AllowedMentionsTypes,
	ComponentType,
	MessageFlags,
} from '#/lib/discord-enums.ts';
import { ForumSchema, ThreadSchema } from '#/schemas/discord.schema.ts';

const API_URL = 'https://discord.com/api/v10' satisfies typeof RouteBases.api;
const TIMEOUT_MS = 10_000;

const PING: APITextDisplayComponent = {
	content: '@here',
	type: ComponentType.TextDisplay,
};

type RequestBody =
	| RESTPatchAPIChannelJSONBody
	| RESTPatchAPIChannelMessageJSONBody
	| RESTPostAPIChannelMessageJSONBody
	| RESTPostAPIGuildForumThreadsJSONBody;

export interface DiscordForumOptions {
	botToken: string;
	channelId: string;
}

/**
 * Posts to a Discord forum channel as a bot.
 */
export class DiscordForum {
	readonly #botToken: string;
	readonly #channelId: string;

	constructor({ botToken, channelId }: DiscordForumOptions) {
		this.#botToken = botToken;
		this.#channelId = channelId;
	}

	async createThread({
		message,
		name,
		ping,
		tags,
	}: {
		message: APIContainerComponent;
		name: string;
		ping: boolean;
		tags: Array<string>;
	}): Promise<Result<string, FetchError>> {
		const tagIds = await this.#findExistingTagIds(tags);
		if (tagIds.isErr()) return Result.err(tagIds.error);

		const thread = await safeFetch(`${API_URL}/channels/${this.#channelId}/threads`, {
			...this.#buildRequest('POST', {
				applied_tags: tagIds.value,
				message: {
					allowed_mentions: {
						// `@here` counts as `everyone`.
						parse: ping ? [AllowedMentionsTypes.Everyone] : [],
					},
					components: ping ? [PING, message] : [message],
					flags: MessageFlags.IsComponentsV2,
				},
				name,
			}),
			schema: ThreadSchema,
			timeout: TIMEOUT_MS,
		});
		return thread.map(({ id }) => id);
	}

	/**
	 * Posting again with the same nonce, as a retry after a lost response does, returns
	 * the first message.
	 */
	async postMessage(
		threadId: string,
		message: APIContainerComponent,
		nonce: string,
	): Promise<Result<Response, FetchError>> {
		return safeFetch(`${API_URL}/channels/${threadId}/messages`, {
			...this.#buildRequest('POST', {
				allowed_mentions: {
					parse: [],
				},
				components: [message],
				enforce_nonce: true,
				flags: MessageFlags.IsComponentsV2,
				nonce,
			}),
			timeout: TIMEOUT_MS,
		});
	}

	async editFirstMessage(
		threadId: string,
		message: APIContainerComponent,
	): Promise<Result<Response, FetchError>> {
		return safeFetch(`${API_URL}/channels/${threadId}/messages/${threadId}`, {
			...this.#buildRequest('PATCH', {
				allowed_mentions: {
					parse: [],
				},
				components: [message],
				flags: MessageFlags.IsComponentsV2,
			}),
			timeout: TIMEOUT_MS,
		});
	}

	async archiveThread(
		threadId: string,
		tags: Array<string>,
	): Promise<Result<Response, FetchError>> {
		const tagIds = await this.#findExistingTagIds(tags);
		if (tagIds.isErr()) return Result.err(tagIds.error);

		return safeFetch(`${API_URL}/channels/${threadId}`, {
			...this.#buildRequest('PATCH', {
				applied_tags: tagIds.value,
				archived: true,
			}),
			timeout: TIMEOUT_MS,
		});
	}

	async #findExistingTagIds(
		names: Array<string>,
	): Promise<Result<Array<string>, FetchError>> {
		const forum = await safeFetch(`${API_URL}/channels/${this.#channelId}`, {
			headers: {
				Authorization: `Bot ${this.#botToken}`,
			},
			schema: ForumSchema,
			timeout: TIMEOUT_MS,
		});

		return forum.map(({ available_tags: tags }) => {
			const ids = new Map(tags.map(({ id, name }) => [name.toLowerCase(), id]));
			return names.flatMap((name) => ids.get(name.toLowerCase()) ?? []);
		});
	}

	#buildRequest(method: 'PATCH' | 'POST', body: RequestBody): RequestInit {
		return {
			body: JSON.stringify(body),
			headers: {
				Authorization: `Bot ${this.#botToken}`,
				'Content-Type': 'application/json',
			},
			method,
		};
	}
}
