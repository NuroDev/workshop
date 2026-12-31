import type { APIEmbed } from 'discord-api-types/v10';

import type { Announcement } from '#/lib/plan.ts';

const PACKAGE_URL = 'https://www.npmjs.com/package';

const COLORS = {
	rejected: 0xed4245,
	released: 0x57f287,
	staged: 0xfee75c,
} satisfies Record<Announcement['event'], number>;

type ReleaseEmbed = APIEmbed & { title: string };

/**
 * Builds the embed that announces a release.
 */
export function buildEmbed({ event, release }: Announcement): ReleaseEmbed {
	const { actor, packageName, tag, version } = release;
	const packageUrl = `${PACKAGE_URL}/${packageName}`;

	return {
		color: COLORS[event],
		fields: [
			{
				inline: true,
				name: 'Tag',
				value: `\`${tag}\``,
			},
			{
				inline: true,
				name: 'Staged by',
				value: actor,
			},
			...(event === 'staged' ? buildCommandFields(release.id) : []),
		],
		title: buildTitle({
			event,
			release,
		}),
		url: event === 'released' ? `${packageUrl}/v/${version}` : packageUrl,
	};
}

/**
 * Names an announcement, such as `@nurodev/vlr-gg 1.2.0 staged`.
 */
export function buildTitle({
	event,
	release,
}: Pick<Announcement, 'event' | 'release'>): string {
	return `${release.packageName} ${release.version} ${event}`;
}

function buildCommandFields(id: string): NonNullable<APIEmbed['fields']> {
	return [
		{
			name: 'Approve',
			value: `\`\`\`\nnpm stage approve ${id}\n\`\`\``,
		},
		{
			name: 'Reject',
			value: `\`\`\`\nnpm stage reject ${id}\n\`\`\``,
		},
	];
}
