import type { JSX } from 'astro/jsx-runtime';
import { Music as MusicIcon } from 'lucide-preact';
import { Card } from '~/components/Card';
import { Inactive } from '~/components/Inactive';
import { DISCORD_ACCOUNT_ID } from '~/constants';
import { useWaid } from '~/hooks/waid';

export function Music(): JSX.Element {
	// TODO(@nurodev): Replace this with types from the `waid` package once it's published.
	const { data } = useWaid<{
		spotify: {
			album: string;
			artist: string;
			artwork: {
				url: string;
			};
		} | null;
		status: {
			code: string;
		};
	}>(DISCORD_ACCOUNT_ID);

	const spotify = data?.spotify as {
		album: string;
		artist: string;
		artwork: { url: string };
		sync_id: string;
	} | null;

	if (!data || data?.status.code === 'offline' || !spotify)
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
					href={`https://open.spotify.com/track/${spotify.sync_id}`}
					rel='noreferrer'
					target='_blank'
					title={`${spotify.album} - ${spotify.artist}`}>
					<img
						alt={`${spotify.album} album artwork`}
						class='h-16 w-16 rounded-md'
						src={spotify.artwork.url}
					/>

					<div class='flex grow flex-col truncate'>
						<h1 class='line-clamp-1 font-bold text-gray-600 text-lg dark:text-white'>
							{spotify.album}
						</h1>
						<h2 class='line-clamp-1 font-normal text-gray-400 text-sm dark:text-gray-600'>
							{spotify.artist}
						</h2>
					</div>
				</a>
			</div>
		</Card>
	);
}
