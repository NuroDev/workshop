import { Link, useNavigate } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import { z } from 'zod/mini';
import { PasskeyButton } from '~/components/auth/passkey-button';
import { Button } from '~/components/ui/button';
import { useAppForm } from '~/components/ui/form';
import { toast } from '~/components/ui/toast';
import { signIn } from '~/lib/auth/client';

const PasswordSchema = z.string().check(z.minLength(1, 'Password is required'));

const LoginSchema = z.object({
	email: z.email('Invalid email address'),
	password: PasswordSchema,
});

export function LoginForm(): JSX.Element {
	const navigate = useNavigate();
	const [formError, setFormError] = useState<string>('');

	const form = useAppForm({
		defaultValues: {
			email: '',
			password: '',
		},
		onSubmit: async ({ value }) => {
			setFormError('');

			const result = await signIn.email({
				email: value.email,
				password: value.password,
			});

			if (result.error) {
				if (result.error.code === 'EMAIL_NOT_VERIFIED') {
					navigate({ to: '/verify-email-sent' });
					return;
				}

				const message = result.error.message ?? 'Login failed';
				setFormError(message);
				toast(message, { type: 'error' });
				return;
			}

			if ((result.data as Record<string, unknown>)?.twoFactorRedirect) {
				navigate({ to: '/two-factor' });
				return;
			}


			navigate({ to: '/dashboard' });
		},
		validators: {
			onSubmit: LoginSchema,
		},
	});

	return (
		<div className='space-y-6'>
			<form
				className='space-y-4'
				onSubmit={(e) => {
					e.preventDefault();
					form.handleSubmit();
				}}>
				<form.AppField
					name='email'
					validators={{
						onBlur: z.email('Invalid email address'),
					}}>
					{(field) => (
						<field.FormInputField
							autoComplete='email'
							label='Email'
							placeholder='you@example.com'
							required
							type='email'
						/>
					)}
				</form.AppField>
				<div>
					<form.AppField
						name='password'
						validators={{ onBlur: PasswordSchema }}>
						{(field) => (
							<field.FormInputField
								autoComplete='current-password'
								label='Password'
								placeholder='Your password'
								required
								type='password'
							/>
						)}
					</form.AppField>
					<div className='mt-1 text-right'>
						<Link
							className='focus-ring text-accent rounded-sm text-sm hover:underline'
							to='/forgot-password'>
							Forgot password?
						</Link>
					</div>
				</div>

				{formError && (
					<p className='text-danger text-center text-sm'>{formError}</p>
				)}

				<form.Subscribe
					selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
					{([canSubmit, isSubmitting]) => (
						<Button
							className='w-full'
							disabled={!canSubmit || isSubmitting}
							type='submit'>
							{isSubmitting ? 'Logging in...' : 'Log in'}
						</Button>
					)}
				</form.Subscribe>
			</form>

			<div className='relative'>
				<div className='absolute inset-0 flex items-center'>
					<div className='border-border w-full border-t' />
				</div>
				<div className='relative flex justify-center text-xs uppercase'>
					<span className='bg-surface text-text-muted px-2'>
						Or continue with
					</span>
				</div>
			</div>

			<PasskeyButton mode='signin' />
		</div>
	);
}
