import { DISCORD_ACCOUNT_ID } from '~/constants';
import { useLanyard } from '~/hooks/lanyard';

import type { JSX } from 'astro/jsx-runtime';

export function Status(): JSX.Element {
	const { loading, status } = useLanyard(DISCORD_ACCOUNT_ID);
	console.log({ loading, status });

	return (
		<section
			class='mt-10 min-h-24 rounded-xl border-2 border-gray-100 px-2 pb-2 dark:border-gray-800'
			id='status'>
			<h3 class='-translate-y-3 mx-4 inline-flex transform-gpu items-center rounded-full border-2 border-gray-100 bg-white px-4 font-bold text-gray-600 text-sm dark:border-gray-800 dark:bg-gray-900 dark:text-white'>
				Listening to
			</h3>

			<div class='flex flex-col items-center justify-center space-y-2'>
				<h2 class='font-bold text-gray-400 text-xl'>Nothing...</h2>
			</div>
		</section>
	);
}
