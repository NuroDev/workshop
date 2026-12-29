import { subscribeToPresence } from '@nurodev/durable-discord-presence/client';
import type { Presence } from '@nurodev/durable-discord-presence/client';
import type { ComponentChildren, JSX, TargetedEvent } from 'preact';
import { useCallback, useEffect, useReducer, useState } from 'preact/hooks';

import { HeadphonesIcon } from '#/components/widget-icons.tsx';

interface WidgetIconProps {
	children: ComponentChildren;
	source: string | null;
}

interface WidgetImages {
	leavingImage: string | null;
	shownImage: string | null;
}

function showNext({ shownImage }: WidgetImages, next: string | null): WidgetImages {
	return {
		leavingImage: shownImage,
		shownImage: next,
	};
}

function WidgetIcon({ children: idleIcon, source }: WidgetIconProps): JSX.Element {
	const [{ leavingImage, shownImage }, show] = useReducer(showNext, {
		leavingImage: null,
		shownImage: source,
	});

	const needsNoLoad = source === null || source === leavingImage;
	if (source !== shownImage && needsNoLoad) show(source);

	const showLoaded = useCallback(
		({ currentTarget }: TargetedEvent<HTMLImageElement>) => {
			if (source === shownImage || currentTarget.getAttribute('src') !== source)
				return;

			// A cached image can load before the browser first draws it hidden, and then it
			// would not fade in. Reading its size applies the hidden style first.
			currentTarget.getBoundingClientRect();
			show(source);
		},
		[show, shownImage, source],
	);

	// Sorted, because an image that moves in the page loses its transition in browsers
	// without `moveBefore`.
	const images = [...new Set([leavingImage, shownImage, source])]
		.filter((image) => image !== null)
		.toSorted();

	return (
		<div className='cell border-line relative border-r'>
			<span
				className='text-ink-muted h-6 w-6 scale-85 opacity-0 transition-[opacity,scale] duration-500 ease-out data-[shown=true]:scale-100 data-[shown=true]:opacity-100 motion-reduce:transition-none'
				data-shown={shownImage === null}>
				{idleIcon}
			</span>
			{images.map((image) => (
				<img
					alt=''
					className='absolute h-10 w-10 max-w-none scale-85 opacity-0 transition-[opacity,scale] duration-500 ease-out data-[shown=true]:scale-100 data-[shown=true]:opacity-100 motion-reduce:transition-none'
					data-shown={image === shownImage}
					key={image}
					onError={showLoaded}
					onLoad={showLoaded}
					src={image}
				/>
			))}
		</div>
	);
}

interface MusicProps {
	spotify: Presence['spotify'];
}

function Music({ spotify }: MusicProps): JSX.Element {
	// The row is the same element in both states, because a new one would not animate.
	const link = spotify && {
		href: `https://open.spotify.com/track/${spotify.trackId}`,
		rel: 'noopener noreferrer',
		target: '_blank',
		title: `${spotify.song} - ${spotify.artist}`,
	};

	return (
		<section
			aria-label='Music'
			className='border-line border-b'
			id='music'>
			<a
				className='group flex items-center'
				{...link}>
				<WidgetIcon source={spotify?.artwork.url ?? null}>
					<HeadphonesIcon />
				</WidgetIcon>
				{spotify ? (
					<div className='flex min-w-0 flex-1 flex-col px-4'>
						<p className='truncate text-sm font-semibold group-hover:underline'>
							{spotify.song}
						</p>
						<p className='text-ink-muted truncate text-xs'>
							{spotify.artist}
						</p>
					</div>
				) : (
					<div className='text-ink-muted flex flex-col px-4'>
						<p className='text-sm font-semibold'>Headphones off</p>
						<p className='text-xs'>Nothing playing right now</p>
					</div>
				)}
			</a>
		</section>
	);
}

interface WidgetsProps {
	/**
	 * The presence to show until the live connection reports another.
	 */
	initialPresence: Presence | null;
	userId: string;
}

/**
 * Shows the music that Discord says its user plays, and follows changes in the browser.
 */
export function Widgets({ initialPresence, userId }: WidgetsProps): JSX.Element {
	const [presence, setPresence] = useState(initialPresence);

	useEffect(() => {
		const subscription = subscribeToPresence({
			onPresence: setPresence,
			url: '/presence',
			userId,
		});
		return () => {
			subscription.unsubscribe();
		};
	}, [userId]);

	const active = presence?.status.code === 'offline' ? null : presence;

	return <Music spotify={active?.spotify ?? null} />;
}
