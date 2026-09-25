import type { DoraPresenceData } from '@discord/listener';
import type { JSX } from 'astro/jsx-runtime';
import { Card } from '~/components/Card';
import { Icon } from '~/components/Icon';
import { WidgetIcon } from '~/components/WidgetIcon';
import { useDora } from '~/hooks/dora';

interface MusicProps {
	initial?: DoraPresenceData | null;
	userId: string;
}

/**
 * Widget showing the track the user is currently listening to on Spotify, via Discord presence
 */
export function Music({ initial, userId }: MusicProps): JSX.Element {
	const { data } = useDora<DoraPresenceData>(userId, { initial });
	const spotify = data?.status.code === 'offline' ? undefined : data?.spotify;

	return (
		<Card
			id='music'
			title='Music'>
			<div class='flex w-full items-center'>
				<a
					class='default-transition default-focus flex w-full items-center'
					href={
						spotify
							? `https://open.spotify.com/track/${spotify.trackId}`
							: undefined
					}
					rel='noreferrer'
					target='_blank'
					title={spotify ? `${spotify.song} - ${spotify.artist}` : undefined}>
					<WidgetIcon
						icon={<Icon name='music-note-sparkle' />}
						imageAlt={spotify ? `${spotify.album} album artwork` : ''}
						imageSrc={spotify?.artwork.url}
					/>

					<div class='flex min-w-0 grow flex-col px-4'>
						<p class='line-clamp-1 text-sm font-semibold text-gray-700 dark:text-gray-200'>
							{spotify?.song ?? 'Nothing right now'}
						</p>
						<p class='line-clamp-1 text-xs text-gray-500 dark:text-gray-400'>
							{spotify?.artist ??
								"I'm not currently listening to any music"}
						</p>
					</div>
				</a>
			</div>
		</Card>
	);
}
