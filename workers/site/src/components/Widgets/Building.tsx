import type { DoraPresenceData } from '@discord/listener';
import type { JSX } from 'astro/jsx-runtime';
import { Card } from '~/components/Card';
import { Icon } from '~/components/Icon';
import { WidgetIcon } from '~/components/WidgetIcon';
import { useDora } from '~/hooks/dora';

interface BuildingProps {
	initial?: DoraPresenceData | null;
	userId: string;
}

/**
 * Widget showing the VS Code file & workspace the user is currently editing, via Discord presence
 */
export function Building({ initial, userId }: BuildingProps): JSX.Element {
	const { data } = useDora<DoraPresenceData>(userId, { initial });
	const vscode = data?.status.code === 'offline' ? undefined : data?.vscode;
	const heading = vscode ? `Editing ${vscode.file}` : 'Nothing right now';
	const subHeading = vscode
		? `in ${vscode.workspace}`
		: "I'm not working on anything right now";

	return (
		<Card
			id='building'
			title='Building'>
			<div class='flex w-full items-center'>
				<WidgetIcon
					crossOrigin='anonymous'
					icon={<Icon name='code-pull-request' />}
					imageAlt='Visual Studio Code logo'
					imageSrc={vscode?.logo.url}
				/>

				<div class='flex min-w-0 grow flex-col px-4'>
					<p
						class='line-clamp-1 text-sm font-semibold text-gray-700 dark:text-gray-200'
						title={vscode ? heading : undefined}>
						{heading}
					</p>
					<p
						class='line-clamp-1 text-xs text-gray-500 dark:text-gray-400'
						title={vscode ? `Workspace: ${vscode.workspace}` : undefined}>
						{subHeading}
					</p>
				</div>
			</div>
		</Card>
	);
}
