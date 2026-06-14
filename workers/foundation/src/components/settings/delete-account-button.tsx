import { type JSX, useState } from 'react';
import TrashIcon from '~/assets/icons/trash.svg?react';
import { Button } from '~/components/ui/button';

import { DeleteAccountDialog } from './delete-account-dialog';

/**
 * Button that opens the account-deletion confirmation dialog.
 */
export function DeleteAccountButton(): JSX.Element {
	const [open, setOpen] = useState<boolean>(false);

	return (
		<>
			<Button
				className='flex items-center gap-2'
				onClick={() => setOpen(true)}
				size='sm'
				variant='danger'>
				<TrashIcon className='h-3 w-3' />
				<span>Delete account</span>
			</Button>

			<DeleteAccountDialog
				onOpenChange={setOpen}
				open={open}
			/>
		</>
	);
}
