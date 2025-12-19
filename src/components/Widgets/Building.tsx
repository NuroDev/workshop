import type { JSX } from 'astro/jsx-runtime';
import { Hammer } from 'lucide-preact';
import { Card } from '~/components/Card';
import { Inactive } from '~/components/Inactive';
import { DISCORD_ACCOUNT_ID } from '~/constants';
import { useWaid } from '~/hooks/waid';

export function Building(): JSX.Element {
	// TODO(@nurodev): Replace this with types from the `waid` package once it's published.
	const { data } = useWaid<{
		status: {
			code: string;
		};
		vscode: {
			file: string | null;
			logo: {
				url: string;
			};
			workspace: string | null;
		} | null;
	}>(DISCORD_ACCOUNT_ID);

	const vscode = data?.vscode;

	if (data?.status.code === 'offline' || !vscode)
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
						src={vscode.logo.url}
					/>

					<div class='flex grow flex-col truncate'>
						<h1
							class='line-clamp-1 font-bold text-gray-600 text-md dark:text-white'
							title={`Editing ${vscode.file}`}>
							Editing {vscode.file}
						</h1>
						<h2
							class='line-clamp-1 font-normal text-gray-400 text-sm dark:text-gray-600'
							title={`Workspace: ${vscode.workspace}`}>
							in {vscode.workspace}
						</h2>
					</div>
				</div>
			</div>
		</Card>
	);
}
