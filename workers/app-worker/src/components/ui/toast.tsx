import { Toast } from '@base-ui/react/toast';
import type { JSX } from 'react';
import XIcon from '~/assets/icons/x.svg?react';

export const toastManager = Toast.createToastManager();

export function ToastProvider({ children }: { children: React.ReactNode }): JSX.Element {
	return (
		<Toast.Provider toastManager={toastManager}>
			{children}
			<Toast.Portal>
				<Toast.Viewport className='fixed top-auto right-4 bottom-4 z-50 mx-auto flex w-80'>
					<ToastList />
				</Toast.Viewport>
			</Toast.Portal>
		</Toast.Provider>
	);
}

function ToastList(): Array<JSX.Element> {
	const { toasts } = Toast.useToastManager();

	return toasts.map((item) => (
		<Toast.Root
			className={[
				'absolute right-0 bottom-0 left-auto z-[calc(1000-var(--toast-index))]',
				'mr-0 h-(--height) w-full origin-bottom',
				'transform-[translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))]',
				'bg-surface border-border rounded-lg border bg-clip-padding p-4 shadow-lg select-none',
				'[--gap:0.75rem]',
				'[--height:var(--toast-frontmost-height,var(--toast-height))]',
				'[--offset-y:calc(var(--toast-offset-y)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-movement-y))]',
				'[--peek:0.75rem]',
				'[--scale:calc(max(0,1-(var(--toast-index)*0.1)))]',
				'[--shrink:calc(1-var(--scale))]',
				'[transition:transform_0.5s_cubic-bezier(0.22,1,0.36,1),opacity_0.5s,height_0.15s]',
				"after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
				'data-ending-style:opacity-0',
				'data-expanded:h-(--toast-height)',
				'data-expanded:transform-[translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--offset-y)))]',
				'data-limited:opacity-0',
				'data-starting-style:transform-[translateY(150%)]',
				'data-ending-style:data-[swipe-direction=down]:transform-[translateY(calc(var(--toast-swipe-movement-y)+150%))]',
				'data-expanded:data-ending-style:data-[swipe-direction=down]:transform-[translateY(calc(var(--toast-swipe-movement-y)+150%))]',
				'data-ending-style:data-[swipe-direction=left]:transform-[translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]',
				'data-expanded:data-ending-style:data-[swipe-direction=left]:transform-[translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]',
				'data-ending-style:data-[swipe-direction=right]:transform-[translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]',
				'data-expanded:data-ending-style:data-[swipe-direction=right]:transform-[translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]',
				'data-ending-style:data-[swipe-direction=up]:transform-[translateY(calc(var(--toast-swipe-movement-y)-150%))]',
				'data-expanded:data-ending-style:data-[swipe-direction=up]:transform-[translateY(calc(var(--toast-swipe-movement-y)-150%))]',
				'[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:transform-[translateY(150%)]',
			].join(' ')}
			key={item.id}
			toast={item}>
			<Toast.Content className='overflow-hidden transition-opacity duration-250 data-behind:pointer-events-none data-behind:opacity-0 data-expanded:pointer-events-auto data-expanded:opacity-100'>
				<div className='flex items-start gap-3'>
					<div className='flex-1'>
						{item.title && (
							<Toast.Title className='text-text-primary text-sm leading-5 font-medium' />
						)}
						<Toast.Description className='text-text-secondary text-sm leading-5' />
					</div>
					<Toast.Close
						aria-label='Close'
						className='focus-ring text-text-muted hover:bg-surface-secondary hover:text-text-primary flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-sm'>
						<XIcon className='h-3.5 w-3.5' />
					</Toast.Close>
				</div>
			</Toast.Content>
		</Toast.Root>
	));
}

export function toast(
	message: string,
	options?: {
		title?: string;
		type?: string;
	},
): void {
	toastManager.add({
		description: message,
		title: options?.title,
		type: options?.type,
	});
}
