import { Card } from '~/components/Card';

import type { LucideIcon } from 'lucide-preact';

import type { CardProps } from '~/components/Card';

interface InactiveProps extends Omit<CardProps, 'children'> {
	heading: string;
	subHeading: string;
	icon: LucideIcon;
}

export function Inactive({ heading, icon: Icon, id, subHeading, title }: InactiveProps) {
	return (
		<Card
			title={title}
			id={id}>
			<div class='flex h-full w-full items-center px-2 pt-6 pb-2'>
				<div class='flex w-full items-center justify-between space-x-3 rounded-md'>
					<div class='flex h-16 w-16 items-center justify-center'>
						<Icon class='mx-auto h-6 w-6 text-gray-400 dark:text-gray-200' />
					</div>

					<div class='flex flex-grow flex-col'>
						<h3 class='font-semibold text-gray-400 text-md dark:text-gray-200'>
							{heading}
						</h3>

						<p class='text-gray-400 text-sm dark:text-gray-600'>
							{subHeading}
						</p>
					</div>
				</div>
			</div>
		</Card>
	);
}
