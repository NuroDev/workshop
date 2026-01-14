import { DISCORD_USER_ID } from 'astro:env/client';
import type { JSX } from 'astro/jsx-runtime';
import { Music as MusicIcon } from 'lucide-preact';

import { Card } from '~/components/Card';
import { Inactive } from '~/components/Inactive';
import { useWaid } from '~/hooks/waid';
import type { WaidData } from '~/types/waid';

interface MusicProps {
	initial?: WaidData | null;
}

export function Music({ initial }: MusicProps): JSX.Element {
	// TODO(@nurodev): Replace this with types from the `waid` package once it's published.
	const { data } = useWaid<WaidData>(DISCORD_USER_ID, { initial });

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
					href={`https://open.spotify.com/track/${data.spotify.sync_id}`}
					rel='noreferrer'
					target='_blank'
					title={`${data.spotify.album} - ${data.spotify.artist}`}>
					<img
						alt={`${data.spotify.album} album artwork`}
						class='h-16 w-16 rounded-md'
						src={data.spotify.artwork.url}
					/>

					<div class='flex grow flex-col truncate'>
						<h1 class='line-clamp-1 font-bold text-gray-600 text-lg dark:text-white'>
							{data.spotify.album}
						</h1>
						<h2 class='line-clamp-1 font-normal text-gray-400 text-sm dark:text-gray-600'>
							{data.spotify.artist}
						</h2>
					</div>
				</a>
			</div>
		</Card>
	);
}
