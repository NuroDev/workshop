import type { DoraPresenceData } from '@discord/listener';
import type { JSX } from 'astro/jsx-runtime';
import { Hammer } from 'lucide-preact';

import { Card } from '#/components/Card.tsx';
import { Inactive } from '#/components/Inactive.tsx';
import { useDora } from '#/hooks/dora.ts';

interface BuildingProps {
	initial?: DoraPresenceData | null;
	userId: string;
}

/**
 * Widget showing the VS Code file & workspace the user is currently editing, via Discord presence
 */
export function Building({ initial, userId }: BuildingProps): JSX.Element {
	const { data } = useDora<DoraPresenceData>(userId, { initial });

	if (data?.status.code === 'offline' || !data?.vscode)
		return (
			<Inactive
				heading='Nothing right now'
				icon={Hammer}
				id='building'
				subHeading="I'm not working on anything right now"
				title='Building'
			/>
		);

	return (
		<Card
			id='building'
			title='Building'>
			<div class='flex h-full w-full items-center px-2 pt-6 pb-2'>
				<div class='flex w-full items-center justify-between space-x-3 rounded-md'>
					<img
						alt='Visual Studio Code logo'
						class='h-16 w-16 rounded-md border-2 border-gray-100 dark:border-gray-900'
						crossorigin='anonymous'
						referrerpolicy='no-referrer'
						src={data.vscode.logo.url}
					/>

					<div class='flex grow flex-col truncate'>
						<h1
							class='text-md line-clamp-1 font-bold text-gray-600 dark:text-white'
							title={`Editing ${data.vscode.file}`}>
							Editing {data.vscode.file}
						</h1>
						<h2
							class='line-clamp-1 text-sm font-normal text-gray-400 dark:text-gray-600'
							title={`Workspace: ${data.vscode.workspace}`}>
							in {data.vscode.workspace}
						</h2>
					</div>
				</div>
			</div>
		</Card>
	);
}
