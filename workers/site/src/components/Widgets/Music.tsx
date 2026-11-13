import type { DoraPresenceData } from '@discord/listener';
import type { JSX } from 'astro/jsx-runtime';
import { Music as MusicIcon } from 'lucide-preact';

import { Card } from '#/components/Card.tsx';
import { Inactive } from '#/components/Inactive.tsx';
import { useDora } from '#/hooks/dora.ts';

interface MusicProps {
	initial?: DoraPresenceData | null;
	userId: string;
}

/**
 * Widget showing the track the user is currently listening to on Spotify, via Discord presence
 */
export function Music({ initial, userId }: MusicProps): JSX.Element {
	const { data } = useDora<DoraPresenceData>(userId, { initial });

	if (!data || data?.status.code === 'offline' || !data?.spotify)
		return (
			<Inactive
				heading='Nothing right now'
				icon={MusicIcon}
				id='music'
				subHeading="I'm not currently listening to any music"
				title='Music'
			/>
		);

	return (
		<Card
			id='music'
			title='Music'>
			<div class='flex h-full w-full items-center px-2 pt-6 pb-2'>
				<a
					class='default-transition default-focus flex w-full items-center justify-between space-x-3 rounded-md'
					href={`https://open.spotify.com/track/${data.spotify.trackId}`}
					rel='noreferrer'
					target='_blank'
					title={`${data.spotify.song} - ${data.spotify.artist}`}>
					<img
						alt={`${data.spotify.album} album artwork`}
						class='h-16 w-16 rounded-md'
						src={data.spotify.artwork.url}
					/>

					<div class='flex grow flex-col truncate'>
						<h1 class='line-clamp-1 text-lg font-bold text-gray-600 dark:text-white'>
							{data.spotify.song}
						</h1>
						<h2 class='line-clamp-1 text-sm font-normal text-gray-400 dark:text-gray-600'>
							{data.spotify.artist}
						</h2>
					</div>
				</a>
			</div>
		</Card>
	);
}
