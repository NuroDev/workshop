import type {
	GuildMemberUpdateData,
	PresenceUpdateData,
} from '#/schemas/discord.schema.ts';
import type { Presence, PresenceUser } from '#/schemas/presence.schema.ts';
import { ReadableStatusEnum } from '#/schemas/utils.schema.ts';
import { ActivityType } from '#/utils/discord-enums.ts';
import { getImageMetadata } from '#/utils/image-metadata.ts';

type Activity = PresenceUpdateData['activities'][number];

type SpotifyActivity = Extract<Activity, { sync_id: string }>;

const APPLICATION_ID_MAP = {
	VSCODE: '383226320970055681',
} as const satisfies Record<string, string>;

/**
 * Normalise a Discord presence, from `PRESENCE_UPDATE` or a guild's `GUILD_CREATE`, into
 * the package's presence shape.
 */
export async function transformPresenceUpdate(
	data: PresenceUpdateData,
	user?: PresenceUser,
): Promise<Presence> {
	const statusCode = data.status;

	let customStatus: Presence['customStatus'] = null;
	let spotifyActivity: SpotifyActivity | undefined;
	let vscode: Presence['vscode'] = null;

	const activities = new Array<Presence['activities'][number]>();
	for (const activity of data.activities) {
		switch (activity.type) {
			case ActivityType.Custom: {
				const { emoji } = activity;
				if (emoji === undefined) break;

				const { animated = false, id, name } = emoji;
				if (id === undefined || id === null) break;

				const assetUrl = new URL(`https://cdn.discordapp.com/emojis/${id}.webp`);

				if (animated) assetUrl.searchParams.set('animated', 'true');

				customStatus = {
					animated,
					asset: {
						height: 128,
						mimeType: 'image/webp',
						url: assetUrl.href,
						width: 128,
					},
					id,
					name,
				};
				break;
			}
			default: {
				if (isSpotifyActivity(activity)) {
					spotifyActivity = activity;
					break;
				}

				if (activity.application_id === APPLICATION_ID_MAP.VSCODE) {
					const largeImage = activity.assets?.large_image;
					vscode = {
						file: activity.details?.replace('Editing ', '') ?? null,
						logo:
							largeImage === undefined
								? null
								: {
										height: 128,
										mimeType: 'image/webp',
										url: `https://cdn.discordapp.com/app-assets/${activity.application_id}/${largeImage}.webp`,
										width: 128,
									},
						workspace: activity.state?.replace('Workspace: ', '') ?? null,
					};
					break;
				}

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

	const spotify = spotifyActivity
		? await transformSpotifyActivity(spotifyActivity)
		: null;

	return {
		activeOn: {
			desktop: 'desktop' in data.client_status,
			mobile: 'mobile' in data.client_status,
			web: 'web' in data.client_status,
		},
		activities,
		customStatus,
		spotify,
		status: {
			code: statusCode,
			message: ReadableStatusEnum[statusCode],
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

function isSpotifyActivity(activity: Activity): activity is SpotifyActivity {
	return 'sync_id' in activity;
}

async function transformSpotifyActivity(
	activity: SpotifyActivity,
): Promise<NonNullable<Presence['spotify']>> {
	const artworkId = activity.assets.large_image.replace('spotify:', '');
	const artworkUrl = `https://i.scdn.co/image/${artworkId}`;
	const dimensions = await getImageMetadata(artworkUrl);

	return {
		album: activity.assets.large_text,
		artist: activity.state,
		artwork: {
			height: dimensions.height,
			mimeType: dimensions.mimeType,
			url: artworkUrl,
			width: dimensions.width,
		},
		song: activity.details,
		timestamps: {
			end: new Date(activity.timestamps.end).toISOString(),
			start: new Date(activity.timestamps.start).toISOString(),
		},
		trackId: activity.sync_id,
	};
}

/**
 * Project a Discord guild member, from `GUILD_MEMBER_UPDATE` or a guild's `GUILD_CREATE`,
 * onto the cached user shape used to enrich subsequent presence updates.
 */
export function transformGuildMemberUpdate(data: GuildMemberUpdateData): PresenceUser {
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
		name: data.user.global_name,
		username: data.user.username,
	};
}
