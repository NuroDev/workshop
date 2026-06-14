import { useRouteContext } from '@tanstack/react-router';
import { type ChangeEvent, type JSX, createContext, useContext, useState } from 'react';
import { removeAvatar, uploadAvatar } from '~/actions/storage.action';
import UploadIcon from '~/assets/icons/upload.svg?react';
import { Button } from '~/components/ui/button';
import { toast } from '~/components/ui/toast';
import { authClient, useSession } from '~/lib/auth/client';

interface AvatarState {
	displayImage: string | null;
	handleFileChange: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
	handleRemove: () => Promise<void>;
	loading: boolean;
	removing: boolean;
}

const AvatarContext = createContext<AvatarState | null>(null);

function useAvatarContext(): AvatarState {
	const ctx = useContext(AvatarContext);
	if (!ctx) throw new Error('Must be used inside AvatarUpload');
	return ctx;
}

/**
 * Provides avatar upload/remove state and preview to its descendant
 * components via context.
 */
export function AvatarUpload({
	children,
}: {
	children: JSX.Element | Array<JSX.Element>;
}): JSX.Element {
	const { session: serverSession } = useRouteContext({ from: '__root__' });
	const { data: clientSession } = useSession();

	const sessionImage = clientSession?.user.image ?? serverSession?.user.image ?? null;

	const [loading, setLoading] = useState(false);
	const [localPreview, setLocalPreview] = useState<string | null>(null);
	const [removing, setRemoving] = useState(false);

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
		<AvatarContext.Provider
			value={{ displayImage, handleFileChange, handleRemove, loading, removing }}>
			{children}
		</AvatarContext.Provider>
	);
}

/**
 * Upload control and hidden file input for selecting a new avatar.
 */
export function AvatarButtons(): JSX.Element {
	const { handleFileChange, loading } = useAvatarContext();

	return (
		<div className='flex shrink-0'>
			<Button
				className='flex items-center gap-1'
				disabled={loading}
				onClick={() => document.getElementById('avatar-input')?.click()}
				size='sm'
				variant='secondary'>
				<UploadIcon className='h-3 w-3' />
				<span>{loading ? 'Uploading...' : 'Upload'}</span>
			</Button>

			<input
				accept='image/*'
				className='hidden'
				id='avatar-input'
				onChange={handleFileChange}
				type='file'
			/>
		</div>
	);
}

/**
 * Avatar preview with a hover-revealed remove button.
 */
export function AvatarImage(): JSX.Element {
	const { displayImage, handleRemove, removing } = useAvatarContext();

	return (
		<div className='group relative mx-auto w-3/4 max-w-48'>
			<div className='bg-surface-secondary aspect-square w-full overflow-hidden rounded-lg'>
				{displayImage ? (
					<img
						alt='Avatar preview'
						className='h-full w-full object-cover'
						src={displayImage}
					/>
				) : (
					<div className='text-text-muted flex h-full items-center justify-center text-2xl'>
						?
					</div>
				)}
			</div>

			{displayImage && (
				<button
					aria-label='Remove avatar'
					className='bg-danger text-danger-foreground absolute -top-2 -right-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full opacity-0 transition-opacity group-hover:opacity-100'
					disabled={removing}
					onClick={handleRemove}
					type='button'>
					<svg
						className='h-3.5 w-3.5'
						fill='none'
						stroke='currentColor'
						strokeLinecap='round'
						strokeLinejoin='round'
						strokeWidth={2}
						viewBox='0 0 24 24'>
						<path d='M18 6 6 18M6 6l12 12' />
					</svg>
				</button>
			)}
		</div>
	);
}
