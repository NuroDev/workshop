import type { JSX } from 'astro/jsx-runtime';
import type { LucideIcon } from 'lucide-preact';

import type { CardProps } from '#/components/Card.tsx';
import { Card } from '#/components/Card.tsx';

interface InactiveProps extends Omit<CardProps, 'children'> {
	heading: string;
	subHeading: string;
	icon: LucideIcon;
}

/**
 * Placeholder card shown when a widget has no active data, with an icon, heading, and sub-heading
 */
export function Inactive({
	heading,
	icon: Icon,
	id,
	subHeading,
	title,
}: InactiveProps): JSX.Element {
	return (
		<Card
			id={id}
			title={title}>
			<div class='flex h-full w-full items-center px-2 pt-6 pb-2'>
				<div class='flex w-full items-center justify-between space-x-3 rounded-md'>
					<div class='flex h-16 w-16 items-center justify-center'>
						<Icon class='mx-auto h-6 w-6 text-gray-400 dark:text-gray-200' />
					</div>

					<div class='flex grow flex-col'>
						<h3 class='text-md font-semibold text-gray-400 dark:text-gray-200'>
							{heading}
						</h3>

						<p class='text-sm text-gray-400 dark:text-gray-600'>
							{subHeading}
						</p>
					</div>
				</div>
			</div>
		</Card>
	);
}
