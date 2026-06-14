import { useRouteContext } from '@tanstack/react-router';
import type { SubmitEvent } from 'react';
import { type JSX, useState } from 'react';
import { Button } from '~/components/ui/button';
import { InputField } from '~/components/ui/input';
import { toast } from '~/components/ui/toast';
import { authClient, useSession } from '~/lib/auth/client';

/**
 * Form for editing the current user's display name and email.
 */
export function ProfileEditor(): JSX.Element {
	const { session: serverSession } = useRouteContext({ from: '__root__' });
	const { data: clientSession } = useSession();

	const currentName = clientSession?.user.name ?? serverSession?.user.name ?? '';
	const currentEmail = clientSession?.user.email ?? serverSession?.user.email ?? '';

	const [name, setName] = useState(currentName);
	const [email, setEmail] = useState(currentEmail);
	const [saving, setSaving] = useState(false);

	const hasChanges = name !== currentName || email !== currentEmail;

	async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();

		const trimmedName = name.trim();
		const trimmedEmail = email.trim();

		if (!trimmedName) {
			toast('Name is required', { type: 'error' });
			return;
		}
		if (!trimmedEmail) {
			toast('Email is required', { type: 'error' });
			return;
		}

		setSaving(true);

		try {
			const updates: Record<string, string> = {};
			if (trimmedName !== currentName) updates.name = trimmedName;
			if (trimmedEmail !== currentEmail) updates.email = trimmedEmail;

			const { error } = await authClient.updateUser(updates);

			if (error) {
				toast(error.message ?? 'Failed to update profile', {
					type: 'error',
				});
				return;
			}

			toast('Profile updated');
		} catch {
			toast('Failed to update profile', { type: 'error' });
		} finally {
			setSaving(false);
		}
	}

	return (
		<form
			className='flex flex-col gap-4'
			onSubmit={handleSubmit}>
			<InputField
				autoComplete='name'
				label='Name'
				name='name'
				onChange={(e) => setName(e.target.value)}
				placeholder='Your name'
				type='text'
				value={name}
			/>
			<InputField
				autoComplete='email'
				label='Email'
				name='email'
				onChange={(e) => setEmail(e.target.value)}
				placeholder='you@example.com'
				type='email'
				value={email}
			/>
			<Button
				disabled={!hasChanges || saving}
				type='submit'
				variant='primary'>
				{saving ? 'Saving...' : 'Save changes'}
			</Button>
		</form>
	);
}
