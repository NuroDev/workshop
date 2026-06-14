import { useNavigate } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import { z } from 'zod/mini';
import { Button } from '~/components/ui/button';
import { useAppForm } from '~/components/ui/form';
import { toast } from '~/components/ui/toast';
import { signUp } from '~/lib/auth/client';

const RegisterSchema = z
	.object({
		confirmPassword: z.string(),
		email: z.email('Invalid email address'),
		name: z.string().check(z.minLength(1, 'Name is required')),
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

/**
 * Account registration form with name, email, and password validation.
 */
export function RegisterForm(): JSX.Element {
	const navigate = useNavigate();

	const [formError, setFormError] = useState<string>('');

	const form = useAppForm({
		defaultValues: {
			confirmPassword: '',
			email: '',
			name: '',
			password: '',
		},
		onSubmit: async ({ value }) => {
			setFormError('');

			const result = await signUp.email({
				email: value.email,
				name: value.name,
				password: value.password,
			});

			if (result.error) {
				const message = result.error.message ?? 'Registration failed';
				setFormError(message);
				toast(message, { type: 'error' });
				return;
			}

			navigate({ to: '/verify-email-sent' });
		},
		validators: {
			onSubmit: RegisterSchema,
		},
	});

	return (
		<form
			className='space-y-4'
			onSubmit={(e) => {
				e.preventDefault();
				form.handleSubmit();
			}}>
			<form.AppField
				name='name'
				validators={{ onBlur: RegisterSchema.shape.name }}>
				{(field) => (
					<field.FormInputField
						autoComplete='name'
						label='Name'
						placeholder='Your name'
						required
					/>
				)}
			</form.AppField>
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
			<form.AppField
				name='password'
				validators={{ onBlur: RegisterSchema.shape.password }}>
				{(field) => (
					<field.FormInputField
						autoComplete='new-password'
						label='Password'
						placeholder='At least 8 characters'
						required
						type='password'
					/>
				)}
			</form.AppField>
			<form.AppField name='confirmPassword'>
				{(field) => (
					<field.FormInputField
						autoComplete='new-password'
						label='Confirm password'
						placeholder='Repeat your password'
						required
						type='password'
					/>
				)}
			</form.AppField>

			{formError && <p className='text-danger text-center text-sm'>{formError}</p>}

			<form.Subscribe
				selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
				{([canSubmit, isSubmitting]) => (
					<Button
						className='w-full'
						disabled={!canSubmit || isSubmitting}
						type='submit'>
						{isSubmitting ? 'Creating account...' : 'Create account'}
					</Button>
				)}
			</form.Subscribe>
		</form>
	);
}
