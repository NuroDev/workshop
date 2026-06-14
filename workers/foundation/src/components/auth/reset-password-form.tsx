import { useNavigate } from '@tanstack/react-router';
import { type JSX, type SubmitEvent, useState } from 'react';
import { z } from 'zod/mini';
import { Button } from '~/components/ui/button';
import { InputField } from '~/components/ui/input';
import { toast } from '~/components/ui/toast';
import { authClient } from '~/lib/auth/client';

const ResetPasswordSchema = z
	.object({
		confirmPassword: z.string(),
		password: z
			.string()
			.check(z.minLength(8, 'Password must be at least 8 characters')),
	})
	.check(
		z.superRefine((data, ctx) => {
			if (data.password !== data.confirmPassword) {
				ctx.addIssue({
					code: 'custom',
					message: 'Passwords do not match',
					path: ['confirmPassword'],
				});
			}
		}),
	);

interface ResetPasswordFormProps {
	token: string;
}

/**
 * Form that sets a new password using the provided reset token.
 */
export function ResetPasswordForm({ token }: ResetPasswordFormProps): JSX.Element {
	const navigate = useNavigate();

	const [confirmPassword, setConfirmPassword] = useState<string>('');
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [loading, setLoading] = useState<boolean>(false);
	const [password, setPassword] = useState<string>('');

	function clearError(field: string): void {
		setErrors((prev) => {
			if (!prev[field]) return prev;
			const { [field]: _, ...rest } = prev;
			return rest;
		});
	}

	async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();
		setErrors({});

		const parsed = ResetPasswordSchema.safeParse({ confirmPassword, password });
		if (!parsed.success) {
			const fieldErrors: Record<string, string> = {};
			for (const issue of parsed.error.issues) {
				const key = issue.path[0];
				if (typeof key === 'string') {
					fieldErrors[key] = issue.message;
				}
			}
			setErrors(fieldErrors);
			toast('Please fix the highlighted errors', {
				title: 'Validation error',
				type: 'error',
			});
			return;
		}

		setLoading(true);

		const result = await authClient.resetPassword({
			newPassword: password,
			token,
		});

		setLoading(false);

		if (result.error) {
			const message = result.error.message ?? 'Failed to reset password';
			setErrors({ form: message });
			toast(message, { type: 'error' });
			return;
		}

		navigate({ to: '/login' });
	}

	return (
		<form
			className='space-y-4'
			onSubmit={handleSubmit}>
			<InputField
				autoComplete='new-password'
				error={errors.password}
				label='New password'
				name='password'
				onChange={(e) => {
					setPassword(e.target.value);
					clearError('password');
				}}
				placeholder='At least 8 characters'
				required
				type='password'
				value={password}
			/>
			<InputField
				autoComplete='new-password'
				error={errors.confirmPassword}
				label='Confirm password'
				name='confirmPassword'
				onChange={(e) => {
					setConfirmPassword(e.target.value);
					clearError('confirmPassword');
				}}
				placeholder='Repeat your password'
				required
				type='password'
				value={confirmPassword}
			/>

			{errors.form && <p className='text-danger text-sm'>{errors.form}</p>}

			<Button
				className='w-full'
				disabled={loading}
				type='submit'>
				{loading ? 'Resetting...' : 'Reset password'}
			</Button>
		</form>
	);
}
