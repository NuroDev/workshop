import { Music as MusicIcon } from 'lucide-preact';

import { DISCORD_ACCOUNT_ID } from '~/constants';
import { useLanyard } from '~/hooks/lanyard';

import type { JSX } from 'astro/jsx-runtime';

import type { LanyardData } from '~/types/lanyard';

interface CardProps {
	children: JSX.Element;
}

function Card({ children }: CardProps) {
	return (
		<section
			class='max-h-24 min-h-24 overflow-hidden rounded-xl border-2 border-gray-100 bg-white px-2 pb-2 md:col-span-5 dark:border-gray-900 dark:bg-gray-950'
			id='status'>
			<h3 class='-translate-y-3 absolute mx-4 inline-flex transform-gpu items-center rounded-full border-2 border-gray-100 bg-white px-4 font-bold text-gray-600 text-sm dark:border-gray-900 dark:bg-gray-950 dark:text-white'>
				Music
			</h3>

			{children}
		</section>
	);
}

function Inactive() {
	return (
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
	);
}

interface MusicProps {
	initialStatus: LanyardData | null;
}

export function Music({ initialStatus }: MusicProps): JSX.Element {
	const { loading, status } = useLanyard(DISCORD_ACCOUNT_ID, {
		initial: initialStatus,
	});

	if (loading || status?.discord_status === 'offline' || !status?.spotify)
		return (
			<Card>
				<Inactive />
			</Card>
		);

	return (
		<Card>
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
