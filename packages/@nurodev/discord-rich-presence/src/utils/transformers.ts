import { ActivityType } from 'discord-api-types/v10';
import type {
	GatewayGuildMemberUpdateDispatchData,
	GatewayPresenceUpdate,
} from 'discord-api-types/v10';

import type { RichPresenceData, RichPresenceUser } from '#/schemas/presence.ts';
import { READABLE_STATUSES, StatusSchema } from '#/schemas/utils.ts';
import { getImageMetadata } from '#/utils/spotify.ts';

/**
 * Normalise a Discord `PRESENCE_UPDATE` payload into the `RichPresenceData` shape.
 *
 * Extracts first-class fields for Spotify (activity type 2), custom statuses (type 4),
 * and Visual Studio Code (matched by application id), and passes through any other
 * activities unchanged. Spotify artwork is resolved to a CDN URL and probed for
 * dimensions via `getImageMetadata`.
 *
 * @param data The Discord `PRESENCE_UPDATE` payload data.
 * @param user Optional cached `RichPresenceUser` to attach to the result; when absent,
 *   name/avatar fields are returned as `null`.
 * @returns The presence data.
 */
export async function transformPresenceUpdate(
	data: GatewayPresenceUpdate,
	user?: RichPresenceUser,
): Promise<RichPresenceData> {
	const status = StatusSchema.safeParse(data.status);
	const statusCode = status.success ? status.data : 'offline';

	let customStatus: RichPresenceData['customStatus'] = null;
	let spotify: RichPresenceData['spotify'] = null;
	let vscode: RichPresenceData['vscode'] = null;

	const activities = new Array<RichPresenceData['activities'][number]>();
	for (const activity of data.activities ?? []) {
		switch (activity.type) {
			// Spotify
			case ActivityType.Listening: {
				const artworkId = activity.assets?.large_image?.replace('spotify:', '');
				const artworkUrl = `https://i.scdn.co/image/${artworkId}`;
				// oxlint-disable-next-line no-await-in-loop -- Activities are read in order, and at most one of them is Spotify.
				const dimensions = await getImageMetadata(artworkUrl);

				const startedAt = activity.timestamps?.start ?? Date.now();
				const endsAt = activity.timestamps?.end ?? Date.now();

				spotify = {
					album: activity.assets?.large_text ?? '',
					artist: activity.state ?? '',
					artwork: {
						height: dimensions.height,
						mimeType: dimensions.mimeType,
						url: artworkUrl,
						width: dimensions.width,
					},
					song: activity.details ?? '',
					timestamps: {
						end: new Date(endsAt).toISOString(),
						start: new Date(startedAt).toISOString(),
					},
					trackId: activity.sync_id ?? '',
				};
				break;
			}
			// Custom Status
			case ActivityType.Custom: {
				const emojiId = activity.emoji?.id ?? '';
				const assetUrl = new URL(
					`https://cdn.discordapp.com/emojis/${emojiId}.webp`,
				);

				const isEmojiAnimated = activity.emoji?.animated ?? false;
				if (isEmojiAnimated) assetUrl.searchParams.set('animated', 'true');

				customStatus = {
					animated: isEmojiAnimated,
					asset: {
						height: 128,
						mimeType: 'image/webp',
						url: assetUrl.href,
						width: 128,
					},
					id: emojiId,
					name: activity.emoji?.name ?? '',
				};
				break;
			}
			// Other activities, such as VSCode and games
			default: {
				// Visual Studio Code
				if (activity.application_id === '383226320970055681') {
					vscode = {
						file: activity.details?.replace('Editing ', '') ?? null,
						logo: {
							height: 128,
							mimeType: 'image/webp',
							url: `https://cdn.discordapp.com/app-assets/${activity.application_id}/${activity.assets?.large_image}.webp`,
							width: 128,
						},
						workspace: activity.state?.replace('Workspace: ', '') ?? null,
					};
					break;
				}

				// Any other unknown activities get passed through as normal
				activities.push({
					application_id: activity.application_id,
					assets: {
						large_image: activity.assets?.large_image,
						large_text: activity.assets?.large_text,
						large_url: activity.assets?.large_url,
						small_image: activity.assets?.small_image,
						small_text: activity.assets?.small_text,
						small_url: activity.assets?.small_url,
					},
					created_at: activity.created_at,
					details: activity.details,
					id: activity.id,
					name: activity.name,
					platform: activity.platform,
					session_id: activity.session_id,
					state: activity.state,
					timestamps: {
						end: activity.timestamps?.end,
						start: activity.timestamps?.start,
					},
					type: activity.type,
				});
				break;
			}
		}
	}

	return {
		activeOn: {
			desktop: 'desktop' in (data.client_status ?? {}),
			mobile: 'mobile' in (data.client_status ?? {}),
			web: 'web' in (data.client_status ?? {}),
		},
		activities,
		customStatus,
		spotify,
		status: {
			code: statusCode,
			message: READABLE_STATUSES[statusCode],
		},
		user: {
			avatar: user?.avatar ?? null,
			id: data.user.id,
			name: user?.name ?? null,
			username: user?.username ?? null,
		},
		vscode,
	};
}

/**
 * Project a Discord `GUILD_MEMBER_UPDATE` payload onto the cached `RichPresenceUser`
 * shape used to enrich subsequent presence updates.
 *
 * Avatar URL is built against Discord's CDN and stored as a 128px webp, or `null` when
 * the member has no custom avatar. The display name comes from `global_name`, or is
 * `null` if unset.
 *
 * @param data The Discord `GUILD_MEMBER_UPDATE` payload data.
 * @returns The user data.
 */
export function transformGuildMemberUpdate(
	data: GatewayGuildMemberUpdateDispatchData,
): RichPresenceUser {
	// `avatar` and `global_name` are `null` on the Discord user object when the
	// member has not set a custom avatar or display name.
	const { avatar } = data.user;

	return {
		avatar: avatar
			? {
					height: 128,
					mimeType: 'image/webp',
					url: `https://cdn.discordapp.com/avatars/${data.user.id}/${avatar}.webp`,
					width: 128,
				}
			: null,
		id: data.user.id,
		name: data.user.global_name ?? null,
		username: data.user.username,
	};
}
