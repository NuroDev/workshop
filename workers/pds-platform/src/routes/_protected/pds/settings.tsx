import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { type JSX, useState } from 'react';

import { destroyPds, getUserPds } from '~/actions/pds.action';
import { Button } from '~/components/ui/button';
import { toast } from '~/components/ui/toast';

export const Route = createFileRoute('/_protected/pds/settings')({
	loader: async () => {
		const pds = await getUserPds();
		if (!pds) throw redirect({ to: '/pds/new' });
		return { pds };
	},
	component: PdsSettingsPage,
});

function PdsSettingsPage(): JSX.Element {
	const { pds } = Route.useLoaderData();
	const navigate = useNavigate();
	const [isDeleting, setIsDeleting] = useState(false);
	const [confirmDelete, setConfirmDelete] = useState(false);

	async function handleDelete() {
		if (!confirmDelete) {
			setConfirmDelete(true);
			return;
		}

		setIsDeleting(true);
		try {
			await destroyPds();
			toast('PDS deleted successfully.', { type: 'success' });
			navigate({ to: '/dashboard' });
		} catch (error) {
			const message =
				error instanceof Error ? error.message : 'Failed to delete PDS';
			toast(message, { type: 'error' });
		} finally {
			setIsDeleting(false);
			setConfirmDelete(false);
		}
	}

	return (
		<div>
			<h1 className='text-text-primary text-2xl font-bold'>
				PDS Settings
			</h1>
			<p className='text-text-secondary mt-1 text-sm'>
				Manage your personal data server configuration.
			</p>

			<div className='mt-8 space-y-8'>
				{/* PDS Info (read-only) */}
				<section className='border-border rounded-lg border p-5'>
					<h2 className='text-text-primary text-base font-semibold'>
						PDS Information
					</h2>
					<dl className='mt-4 space-y-3'>
						<div>
							<dt className='text-text-muted text-xs'>
								Hostname
							</dt>
							<dd className='text-text-primary font-mono text-sm'>
								{pds.pdsHostname}
							</dd>
						</div>
						<div>
							<dt className='text-text-muted text-xs'>Handle</dt>
							<dd className='text-text-primary font-mono text-sm'>
								@{pds.handle}
							</dd>
						</div>
						<div>
							<dt className='text-text-muted text-xs'>DID</dt>
							<dd className='text-text-primary font-mono text-sm'>
								{pds.did}
							</dd>
						</div>
						<div>
							<dt className='text-text-muted text-xs'>
								Signing Key (Public)
							</dt>
							<dd className='text-text-primary truncate font-mono text-xs'>
								{pds.signingKeyPublic}
							</dd>
						</div>
					</dl>
				</section>

				{/* Danger Zone */}
				<section className='border-danger/30 rounded-lg border p-5'>
					<h2 className='text-danger text-base font-semibold'>
						Danger Zone
					</h2>
					<p className='text-text-secondary mt-2 text-sm'>
						Deleting your PDS will permanently remove your worker,
						storage bucket, and all associated data. This action
						cannot be undone.
					</p>
					<div className='mt-4'>
						<Button
							disabled={isDeleting}
							onClick={handleDelete}
							variant='danger'>
							{isDeleting
								? 'Deleting...'
								: confirmDelete
									? 'Confirm deletion'
									: 'Delete PDS'}
						</Button>
						{confirmDelete && !isDeleting && (
							<Button
								className='ml-2'
								onClick={() => setConfirmDelete(false)}
								variant='ghost'>
								Cancel
							</Button>
						)}
					</div>
				</section>
			</div>
		</div>
	);
}
