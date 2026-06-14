import { type JSX, type SubmitEvent, useState } from 'react';
import EditIcon from '~/assets/icons/edit.svg?react';
import KeyIcon from '~/assets/icons/key.svg?react';
import TrashIcon from '~/assets/icons/trash.svg?react';
import { Button } from '~/components/ui/button';
import { passkeyActions, useListPasskeys } from '~/lib/auth/client';

interface Passkey {
	createdAt: Date;
	id: string;
	name?: string | null | undefined;
}

interface PasskeyListProps {
	initialPasskeys: Array<Passkey>;
}

/**
 * Lists registered passkeys with inline rename and delete controls.
 */
export function PasskeyList({ initialPasskeys }: PasskeyListProps): JSX.Element {
	const { data: clientPasskeys } = useListPasskeys();
	const passkeys = clientPasskeys ?? initialPasskeys;

	const [deleting, setDeleting] = useState<string | null>(null);
	const [editing, setEditing] = useState<string | null>(null);
	const [editName, setEditName] = useState<string>('');
	const [error, setError] = useState<string>('');

	async function handleDelete(id: string): Promise<void> {
		setError('');
		setDeleting(id);

		const result = await passkeyActions.deletePasskey({ id });
		setDeleting(null);

		if (result?.error) {
			setError(result.error.message ?? 'Failed to delete passkey');
		}
	}

	function startEditing(id: string, currentName: string): void {
		setEditing(id);
		setEditName(currentName);
		setError('');
	}

	async function handleRename(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();
		if (!editing || !editName.trim()) return;

		setError('');
		const result = await passkeyActions.updatePasskey({
			id: editing,
			name: editName.trim(),
		});

		if (result?.error) {
			setError(result.error.message ?? 'Failed to rename passkey');
			return;
		}

		setEditing(null);
	}

	if (!passkeys || passkeys.length === 0)
		return (
			<div className='flex h-full w-full items-center justify-center'>
				<p className='text-text-muted text-sm'>No passkeys registered yet.</p>
			</div>
		);

	return (
		<div className='space-y-2'>
			{error && <p className='text-danger text-sm'>{error}</p>}
			<ul className='space-y-2'>
				{passkeys.map((pk) => (
					<li
						className='border-border bg-surface-secondary h-16 rounded-lg border px-4 py-3'
						key={pk.id}>
						{editing === pk.id ? (
							<form
								className='flex h-full items-center gap-2'
								onSubmit={handleRename}>
								<input
									autoFocus
									className='border-border bg-surface text-text-primary focus:border-accent flex-1 rounded-md border px-2 py-1 text-sm focus:outline-none'
									onChange={(e) => setEditName(e.target.value)}
									value={editName}
								/>
								<Button
									size='sm'
									type='submit'>
									Save
								</Button>
								<Button
									onClick={() => setEditing(null)}
									size='sm'
									type='button'
									variant='ghost'>
									Cancel
								</Button>
							</form>
						) : (
							<div className='flex items-center justify-between'>
								<div className='flex items-center gap-3'>
									<KeyIcon />
									<div>
										<p className='text-text-primary text-sm font-medium'>
											{pk.name || 'Unnamed passkey'}
										</p>
										<p className='text-text-muted text-xs'>
											Added{' '}
											{new Date(pk.createdAt).toLocaleDateString()}
										</p>
									</div>
								</div>
								<div className='flex items-center gap-1'>
									<Button
										className='flex items-center gap-1'
										onClick={() => startEditing(pk.id, pk.name ?? '')}
										size='sm'
										variant='ghost'>
										<EditIcon className='h-3 w-3' />
										<span>Edit</span>
									</Button>
									<Button
										className='flex items-center gap-1'
										disabled={deleting === pk.id}
										onClick={() => handleDelete(pk.id)}
										size='sm'
										variant='danger'>
										<TrashIcon className='h-3 w-3' />
										<span>
											{deleting === pk.id
												? 'Removing...'
												: 'Remove'}
										</span>
									</Button>
								</div>
							</div>
						)}
					</li>
				))}
			</ul>
		</div>
	);
}
