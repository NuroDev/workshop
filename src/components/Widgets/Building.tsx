import { Hammer } from 'lucide-preact';

import { Card } from '~/components/Card';
import { DISCORD_ACCOUNT_ID } from '~/constants';
import { useLanyard } from '~/hooks/lanyard';

import type { JSX } from 'astro/jsx-runtime';

import type { LanyardData } from '~/types/lanyard';

interface BuildingProps {
	initial: LanyardData | null;
}

export function Building({ initial }: BuildingProps): JSX.Element {
	const { status } = useLanyard(DISCORD_ACCOUNT_ID, { initial });

	const activity = status?.activities.find(
		(activity) =>
			activity.application_id === '383226320970055681' ||
			activity.name === 'Visual Studio Code',
	);

	if (
		status?.discord_status === 'offline' ||
		!activity ||
		!activity.assets?.large_image
	)
		return (
			<Card
				title='Building'
				id='building'>
				<div class='flex h-full w-full items-center px-2 pt-6 pb-2'>
					<div class='flex w-full items-center justify-between space-x-3 rounded-md'>
						<div class='flex h-16 w-16 items-center justify-center'>
							<Hammer class='mx-auto h-6 w-6' />
						</div>

						<div class='flex flex-grow flex-col'>
							<h3 class='font-semibold text-gray-900 text-md dark:text-gray-200'>
								Nothing right now
							</h3>

							<p class='text-gray-400 text-sm dark:text-gray-600'>
								I'm not working on anything right now
							</p>
						</div>
					</div>
				</div>
			</Card>
		);

	return (
		<Card
			title='Building'
			id='building'>
			<div class='flex h-full w-full items-center px-2 pt-6 pb-2'>
				<div class='flex w-full items-center justify-between space-x-3 rounded-md'>
					<img
						alt={`${activity.name} icon`}
						class='h-16 w-16 rounded-md border-2 border-gray-100 dark:border-gray-900'
						src={`https://cdn.discordapp.com/app-assets/${activity.application_id}/${activity.assets.large_image}.webp`}
					/>

					<div class='flex flex-grow flex-col'>
						<h1
							class='line-clamp-1 font-bold text-black text-md dark:text-white'
							title={activity.details}>
							{activity.details}
						</h1>
						<h2
							class='line-clamp-1 font-normal text-gray-400 text-sm dark:text-gray-600'
							title={activity.state}>
							{activity.state}
						</h2>
					</div>
				</div>
			</div>
		</Card>
	);
}
