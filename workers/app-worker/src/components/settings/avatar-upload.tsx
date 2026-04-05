import { useRouteContext } from '@tanstack/react-router';
import { type ChangeEvent, type JSX, useState } from 'react';
import { removeAvatar, uploadAvatar } from '~/actions/storage.action';
import TrashIcon from '~/assets/icons/trash.svg?react';
import UploadIcon from '~/assets/icons/upload.svg?react';
import { Button } from '~/components/ui/button';
import { toast } from '~/components/ui/toast';
import { authClient, useSession } from '~/lib/auth/client';

export function AvatarUpload(): JSX.Element {
	const { session: serverSession } = useRouteContext({ from: '__root__' });
	const { data: clientSession } = useSession();

	const sessionImage = clientSession?.user.image ?? serverSession?.user.image ?? null;

	const [loading, setLoading] = useState<boolean>(false);
	const [localPreview, setLocalPreview] = useState<string | null>(null);
	const [removing, setRemoving] = useState<boolean>(false);

	const displayImage = localPreview ?? sessionImage;

	async function handleFileChange(e: ChangeEvent<HTMLInputElement>): Promise<void> {
		const file = e.target.files?.[0];
		if (!file) return;

		setLocalPreview(URL.createObjectURL(file));
		setLoading(true);

		const formData = new FormData();
		formData.append('file', file);

		try {
			const { url } = await uploadAvatar({ data: formData });
			await authClient.updateUser({ image: url });
			setLocalPreview(null);
			toast('Avatar uploaded successfully');
		} catch {
			setLocalPreview(null);
			toast('Failed to upload avatar', { type: 'error' });
		} finally {
			setLoading(false);
		}
	}

	async function handleRemove(): Promise<void> {
		setRemoving(true);

		try {
			await removeAvatar();
			await authClient.updateUser({ image: '' });
			setLocalPreview(null);
			toast('Avatar removed');
		} catch {
			toast('Failed to remove avatar', { type: 'error' });
		} finally {
			setRemoving(false);
		}
	}

	return (
		<div className='flex flex-1 items-center gap-4'>
			<div className='border-border bg-surface-secondary flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border'>
				{displayImage ? (
					<img
						alt='Avatar preview'
						className='h-full w-full object-cover'
						src={displayImage}
					/>
				) : (
					<span className='text-text-muted text-xl'>?</span>
				)}
			</div>
			<div className='flex w-full flex-col gap-2'>
				<Button
					className='flex w-full items-center gap-1'
					disabled={loading || removing}
					onClick={() => document.getElementById('avatar-input')?.click()}
					size='sm'
					variant='secondary'>
					<UploadIcon className='h-3 w-3' />
					<span>{loading ? 'Uploading...' : 'Upload'}</span>
				</Button>

				{displayImage && (
					<Button
						className='flex w-full items-center gap-1'
						disabled={loading || removing}
						onClick={handleRemove}
						size='sm'
						variant='danger'>
						<TrashIcon className='h-3 w-3' />
						<span>{removing ? 'Removing...' : 'Remove'}</span>
					</Button>
				)}

				<input
					accept='image/*'
					className='hidden'
					id='avatar-input'
					onChange={handleFileChange}
					type='file'
				/>
			</div>
		</div>
	);
}
