import { useNavigate } from '@tanstack/react-router';
import { type JSX, type SubmitEvent, useState } from 'react';
import { z } from 'zod';
import { Button } from '~/components/ui/button';
import { InputField } from '~/components/ui/input';
import { signUp } from '~/lib/auth/client';

const RegisterSchema = z
	.object({
		confirmPassword: z.string(),
		email: z.email('Invalid email address'),
		name: z.string().min(1, 'Name is required'),
		password: z.string().min(8, 'Password must be at least 8 characters'),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: 'Passwords do not match',
		path: ['confirmPassword'],
	});

type RegisterFormData = z.infer<typeof RegisterSchema>;

export function RegisterForm(): JSX.Element {
	const navigate = useNavigate();

	const [errors, setErrors] = useState<Record<string, string>>({});
	const [form, setForm] = useState<RegisterFormData>({
		confirmPassword: '',
		email: '',
		name: '',
		password: '',
	});
	const [loading, setLoading] = useState<boolean>(false);

	function updateField(field: string, value: string): void {
		setForm((prev) => ({
			...prev,
			[field]: value,
		}));
	}

	async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();
		setErrors({});

		const parsed = RegisterSchema.safeParse(form);
		if (!parsed.success) {
			const fieldErrors: Record<string, string> = {};
			for (const issue of parsed.error.issues) {
				const key = issue.path[0];
				if (typeof key === 'string') {
					fieldErrors[key] = issue.message;
				}
			}
			setErrors(fieldErrors);
			return;
		}

		setLoading(true);

		const result = await signUp.email({
			email: form.email,
			name: form.name,
			password: form.password,
		});

		setLoading(false);

		if (result.error) {
			setErrors({
				form: result.error.message ?? 'Registration failed',
			});
			return;
		}

		navigate({
			to: '/dashboard',
		});
	}

	return (
		<form
			className='space-y-4'
			onSubmit={handleSubmit}>
			<InputField
				autoComplete='name'
				error={errors.name}
				label='Name'
				name='name'
				onChange={(e) => updateField('name', e.target.value)}
				placeholder='Your name'
				required
				value={form.name}
			/>
			<InputField
				autoComplete='email'
				error={errors.email}
				label='Email'
				name='email'
				onChange={(e) => updateField('email', e.target.value)}
				placeholder='you@example.com'
				required
				type='email'
				value={form.email}
			/>
			<InputField
				autoComplete='new-password'
				error={errors.password}
				label='Password'
				name='password'
				onChange={(e) => updateField('password', e.target.value)}
				placeholder='At least 8 characters'
				required
				type='password'
				value={form.password}
			/>
			<InputField
				autoComplete='new-password'
				error={errors.confirmPassword}
				label='Confirm password'
				name='confirmPassword'
				onChange={(e) => updateField('confirmPassword', e.target.value)}
				placeholder='Repeat your password'
				required
				type='password'
				value={form.confirmPassword}
			/>

			{errors.form && (
				<p className='text-danger text-center text-sm'>{errors.form}</p>
			)}

			<Button
				className='w-full'
				disabled={loading}
				type='submit'>
				{loading ? 'Creating account...' : 'Create account'}
			</Button>
		</form>
	);
}
