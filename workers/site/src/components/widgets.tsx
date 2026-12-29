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
		<div className='relative flex h-16 w-16 shrink-0 items-center justify-center'>
			<span
				className='text-ink-muted h-6 w-6 scale-85 opacity-0 transition-[opacity,scale] duration-500 ease-out data-[shown=true]:scale-100 data-[shown=true]:opacity-100 motion-reduce:transition-none'
				data-shown={shownImage === null}>
				{idleIcon}
			</span>
			{images.map((image) => (
				<img
					alt=''
					className='border-line absolute left-0 h-16 w-16 max-w-none scale-85 rounded-md border-2 opacity-0 transition-[opacity,scale] duration-500 ease-out data-[shown=true]:scale-100 data-[shown=true]:opacity-100 motion-reduce:transition-none'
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
			className='card pb-5 md:col-span-4'
			id='music'>
			<h2 className='card-title'>Music</h2>
			<a
				className='group flex items-center gap-3 rounded-md px-2'
				{...link}>
				<WidgetIcon source={spotify?.artwork.url ?? null}>
					<HeadphonesIcon />
				</WidgetIcon>
				{spotify ? (
					<div className='flex flex-1 flex-col truncate'>
						<p className='text-ink truncate font-bold group-hover:underline'>
							{spotify.song}
						</p>
						<p className='text-ink-muted truncate text-sm'>
							{spotify.artist}
						</p>
					</div>
				) : (
					<div className='text-ink-muted flex grow flex-col'>
						<p className='font-semibold'>Headphones off</p>
						<p className='text-2xs'>Nothing playing right now</p>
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
