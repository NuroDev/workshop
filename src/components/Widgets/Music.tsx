import { Music as MusicIcon } from 'lucide-preact';

import { Card } from '~/components/Card';
import { DISCORD_ACCOUNT_ID } from '~/constants';
import { useLanyard } from '~/hooks/lanyard';

import type { JSX } from 'astro/jsx-runtime';

import type { LanyardData } from '~/types/lanyard';

interface MusicProps {
	initial: LanyardData | null;
}

export function Music({ initial }: MusicProps): JSX.Element {
	const { status } = useLanyard(DISCORD_ACCOUNT_ID, { initial });

	if (!status || status?.discord_status === 'offline' || !status?.spotify)
		return (
			<Card
				title='Music'
				id='music'>
				<div class='flex h-full w-full items-center px-2 pt-6 pb-2'>
					<div class='flex w-full items-center justify-between space-x-3 rounded-md'>
						<div class='flex h-16 w-16 items-center justify-center'>
							<MusicIcon class='mx-auto h-6 w-6' />
						</div>

						<div class='flex flex-grow flex-col'>
							<h3 class='font-semibold text-gray-900 text-md dark:text-gray-200'>
								Nothing right now
							</h3>

							<p class='text-gray-400 text-sm dark:text-gray-600'>
								I'm not currently listening to any music
							</p>
						</div>
					</div>
				</div>
			</Card>
		);

	return (
		<Card
			title='Music'
			id='music'>
			<div class='flex h-full w-full items-center px-2 pt-6 pb-2'>
				<a
					class='default-transition default-focus flex w-full items-center justify-between space-x-3 rounded-md'
					href={`https://open.spotify.com/track/${status.spotify.track_id}`}
					rel='noreferrer'
					target='_blank'>
					<img
						alt={`${status.spotify.album} album artwork`}
						class='h-16 w-16 rounded-md'
						src={status.spotify.album_art_url}
					/>

					<div class='flex flex-grow flex-col'>
						<h1
							class='line-clamp-1 font-bold text-black text-lg dark:text-white'
							title={status.spotify.song}>
							{status.spotify.song}
						</h1>
						<h2
							class='line-clamp-1 font-normal text-gray-400 text-sm dark:text-gray-600'
							title={status.spotify.artist}>
							{status.spotify.artist}
						</h2>
					</div>
				</a>
			</div>
		</Card>
	);
}
