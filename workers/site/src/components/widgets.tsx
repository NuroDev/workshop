import { subscribeToPresence } from '@nurodev/durable-discord-presence/client';
import type { Presence } from '@nurodev/durable-discord-presence/client';
import type { ComponentChildren, JSX, TargetedEvent } from 'preact';
import { useCallback, useEffect, useReducer, useState } from 'preact/hooks';

import { CraneIcon, HeadphonesIcon } from '#/components/widget-icons.tsx';

interface CardProps {
	children: ComponentChildren;
	id: string;
	title: string;
}

function Card({ children, id, title }: CardProps): JSX.Element {
	return (
		<section
			className='max-h-24 min-h-24 overflow-hidden rounded-xl border-2 border-gray-100 bg-white px-2 pb-2 md:col-span-5 dark:border-gray-900 dark:bg-gray-950'
			id={id}>
			<h3 className='absolute mx-4 inline-flex -translate-y-3 transform-gpu items-center rounded-full border-2 border-gray-100 bg-white px-4 text-sm font-bold text-gray-600 dark:border-gray-900 dark:bg-gray-950 dark:text-white'>
				{title}
			</h3>
			<div className='flex h-full w-full items-center px-2 pt-6 pb-2'>
				{children}
			</div>
		</section>
	);
}

interface WidgetIconProps {
	children: ComponentChildren;
	className: string;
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

function WidgetIcon({
	children: idleIcon,
	className,
	source,
}: WidgetIconProps): JSX.Element {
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
		<div className='relative flex h-16 w-16 items-center justify-center'>
			<span
				className='h-6 w-6 scale-85 text-gray-400 opacity-0 transition-[opacity,scale] duration-500 ease-out data-[shown=true]:scale-100 data-[shown=true]:opacity-100 motion-reduce:transition-none dark:text-gray-200'
				data-shown={shownImage === null}>
				{idleIcon}
			</span>
			{images.map((image) => (
				<img
					alt=''
					className={`absolute left-0 h-16 w-16 max-w-none scale-85 opacity-0 transition-[opacity,scale] duration-500 ease-out data-[shown=true]:scale-100 data-[shown=true]:opacity-100 motion-reduce:transition-none ${className}`}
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

interface IdleProps {
	reason: string;
}

function Idle({ reason }: IdleProps): JSX.Element {
	return (
		<div className='flex grow flex-col'>
			<p className='font-semibold text-gray-400 dark:text-gray-200'>
				Nothing right now
			</p>
			<p className='text-sm text-gray-400 dark:text-gray-600'>{reason}</p>
		</div>
	);
}

interface BuildingProps {
	vscode: Presence['vscode'];
}

function Building({ vscode }: BuildingProps): JSX.Element {
	return (
		<Card
			id='building'
			title='Building'>
			<div className='flex w-full items-center space-x-3'>
				<WidgetIcon
					className='rounded-md border-2 border-gray-100 dark:border-gray-900'
					source={vscode?.logo?.url ?? null}>
					<CraneIcon />
				</WidgetIcon>
				{vscode ? (
					<div className='flex flex-1 flex-col truncate'>
						<p className='truncate font-bold text-gray-600 dark:text-white'>
							{vscode.file
								? `Editing ${vscode.file}`
								: 'Visual Studio Code'}
						</p>
						{vscode.workspace && (
							<p className='truncate text-sm text-gray-400 dark:text-gray-600'>
								{`in ${vscode.workspace}`}
							</p>
						)}
					</div>
				) : (
					<Idle reason="I'm not working on anything right now" />
				)}
			</div>
		</Card>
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
		<Card
			id='music'
			title='Music'>
			<a
				className='default-transition default-focus flex w-full items-center space-x-3 rounded-md'
				{...link}>
				<WidgetIcon
					className='rounded-md'
					source={spotify?.artwork.url ?? null}>
					<HeadphonesIcon />
				</WidgetIcon>
				{spotify ? (
					<div className='flex flex-1 flex-col truncate'>
						<p className='truncate text-lg font-bold text-gray-600 dark:text-white'>
							{spotify.song}
						</p>
						<p className='truncate text-sm text-gray-400 dark:text-gray-600'>
							{spotify.artist}
						</p>
					</div>
				) : (
					<Idle reason="I'm not currently listening to any music" />
				)}
			</a>
		</Card>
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
 * Shows what Discord says its user is doing, and follows changes in the browser.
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

	return (
		<>
			<Building vscode={active?.vscode ?? null} />
			<Music spotify={active?.spotify ?? null} />
		</>
	);
}
