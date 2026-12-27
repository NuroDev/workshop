import { subscribeToPresence } from '@nurodev/durable-discord-presence/client';
import type { Presence } from '@nurodev/durable-discord-presence/client';
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';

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

interface IdleProps {
	children: ComponentChildren;
	reason: string;
}

function Idle({ children, reason }: IdleProps): JSX.Element {
	return (
		<div className='flex w-full items-center space-x-3'>
			<div className='flex h-16 w-16 items-center justify-center'>
				<span className='h-6 w-6 text-gray-400 dark:text-gray-200'>
					{children}
				</span>
			</div>
			<div className='flex grow flex-col'>
				<p className='font-semibold text-gray-400 dark:text-gray-200'>
					Nothing right now
				</p>
				<p className='text-sm text-gray-400 dark:text-gray-600'>{reason}</p>
			</div>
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
			{vscode ? (
				<div className='flex w-full items-center space-x-3'>
					{vscode.logo && (
						<img
							alt=''
							className='h-16 w-16 rounded-md border-2 border-gray-100 dark:border-gray-900'
							src={vscode.logo.url}
						/>
					)}
					<div className='flex grow flex-col truncate'>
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
				</div>
			) : (
				<Idle reason="I'm not working on anything right now">
					<CraneIcon />
				</Idle>
			)}
		</Card>
	);
}

interface MusicProps {
	spotify: Presence['spotify'];
}

function Music({ spotify }: MusicProps): JSX.Element {
	return (
		<Card
			id='music'
			title='Music'>
			{spotify ? (
				<a
					className='default-transition default-focus flex w-full items-center space-x-3 rounded-md'
					href={`https://open.spotify.com/track/${spotify.trackId}`}
					rel='noopener noreferrer'
					target='_blank'
					title={`${spotify.song} - ${spotify.artist}`}>
					<img
						alt=''
						className='h-16 w-16 rounded-md'
						src={spotify.artwork.url}
					/>
					<div className='flex grow flex-col truncate'>
						<p className='truncate text-lg font-bold text-gray-600 dark:text-white'>
							{spotify.song}
						</p>
						<p className='truncate text-sm text-gray-400 dark:text-gray-600'>
							{spotify.artist}
						</p>
					</div>
				</a>
			) : (
				<Idle reason="I'm not currently listening to any music">
					<HeadphonesIcon />
				</Idle>
			)}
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
