import { SITE_TITLE } from '~/constants';

type DefaultOGProps = object;

export const DefaultOG = (_props: DefaultOGProps) => (
	<div tw='w-full h-full flex items-center justify-center relative px-22 bg-white'>
		<div tw='w-[200px] h-[200px] flex rounded-3xl overflow-hidden' />

		<div tw='absolute left-8 bottom-8 flex items-center'>
			<div tw='text-primary-500 text-3xl'>{SITE_TITLE}</div>
		</div>
	</div>
);
