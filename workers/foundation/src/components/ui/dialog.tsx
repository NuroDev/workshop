import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import type { ComponentProps, JSX, ReactElement, ReactNode } from 'react';

interface DialogProps {
	children: ReactNode;
	description?: string;
	onOpenChange?: (open: boolean) => void;
	open?: boolean;
	title: string;
	trigger?: ReactElement;
}

/**
 * Modal dialog with title, optional description, and an optional trigger,
 * wrapping Base UI's Dialog.
 */
export function Dialog({
	children,
	description,
	onOpenChange,
	open,
	title,
	trigger,
}: DialogProps): JSX.Element {
	return (
		<BaseDialog.Root
			onOpenChange={onOpenChange}
			open={open}>
			{trigger && <BaseDialog.Trigger render={trigger} />}
			<BaseDialog.Portal>
				<BaseDialog.Backdrop className='fixed inset-0 bg-black/50 backdrop-blur-sm' />
				<BaseDialog.Popup className='border-border bg-surface fixed top-1/2 left-1/2 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border p-6 shadow-xl'>
					<BaseDialog.Title className='text-text-primary text-lg font-semibold'>
						{title}
					</BaseDialog.Title>
					{description && (
						<BaseDialog.Description className='text-text-secondary mt-1 text-sm'>
							{description}
						</BaseDialog.Description>
					)}
					<div className='mt-4'>{children}</div>
				</BaseDialog.Popup>
			</BaseDialog.Portal>
		</BaseDialog.Root>
	);
}

/**
 * Element that closes the enclosing Dialog when activated.
 */
export function DialogClose(props: ComponentProps<typeof BaseDialog.Close>): JSX.Element {
	return <BaseDialog.Close {...props} />;
}
