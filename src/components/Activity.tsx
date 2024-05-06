import { DISCORD_ACCOUNT_ID } from '~/constants';
import { cn } from '~/utils/cn';
import { useLanyard } from '~/utils/lanyard';

export function Activity() {
	const { loading, status } = useLanyard(DISCORD_ACCOUNT_ID);

	if (loading || !status || status.discord_status === 'offline')
		return (
			<div
				aria-label='View my current Discord Status'
				class='absolute right-2 bottom-2 z-20 flex h-4 w-4 rounded-full ring-4 ring-white md:h-5 md:w-5 dark:ring-gray-900'>
				<span class='relative inline-flex h-4 w-4 rounded-full bg-gray-300 md:h-5 md:w-5' />
			</div>
		);

	return (
		<a
			aria-label='View my current Discord Status'
			class='default-transition default-focus absolute right-2 bottom-2 z-20 flex h-4 w-4 rounded-full ring-4 ring-white md:h-5 md:w-5 dark:ring-gray-900'
			href='/'>
			<span
				class={cn(
					'absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75 motion-safe:animate-ping',
					{
						'bg-red-400': status.discord_status === 'dnd',
						'bg-yellow-400': status.discord_status === 'idle',
						'bg-green-400': status.discord_status === 'online',
					},
				)}
			/>

			<span
				class={cn(
					'relative inline-flex h-4 w-4 rounded-full bg-green-500 md:h-5 md:w-5',
					{
						'bg-red-500': status.discord_status === 'dnd',
						'bg-yellow-500': status.discord_status === 'idle',
						'bg-green-500': status.discord_status === 'online',
					},
				)}
			/>
		</a>
	);
}
