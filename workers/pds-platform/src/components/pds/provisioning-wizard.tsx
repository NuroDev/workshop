import { useNavigate } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import { z } from 'zod/mini';

import { createPds } from '~/actions/pds.action';
import { Button } from '~/components/ui/button';
import { useAppForm } from '~/components/ui/form';
import { InputField } from '~/components/ui/input';
import { Select } from '~/components/ui/select';
import { toast } from '~/components/ui/toast';

const STEPS = ['Hostname', 'Handle', 'Password', 'Region', 'Review'] as const;

const DATA_LOCATION_OPTIONS = [
	{ label: 'Automatic (closest region)', value: 'auto' },
	{ label: 'European Union (GDPR guarantee)', value: 'eu' },
	{ label: 'Western North America', value: 'wnam' },
	{ label: 'Eastern North America', value: 'enam' },
	{ label: 'South America', value: 'sam' },
	{ label: 'Western Europe', value: 'weur' },
	{ label: 'Eastern Europe', value: 'eeur' },
	{ label: 'Asia Pacific', value: 'apac' },
	{ label: 'Oceania', value: 'oc' },
	{ label: 'Africa', value: 'afr' },
	{ label: 'Middle East', value: 'me' },
];

const HostnameSchema = z
	.string()
	.check(
		z.minLength(3, 'Must be at least 3 characters'),
		z.maxLength(63, 'Must be at most 63 characters'),
		z.regex(
			/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/,
			'Lowercase letters, numbers, and hyphens only',
		),
	);

const PasswordSchema = z
	.string()
	.check(z.minLength(8, 'Must be at least 8 characters'));

interface WizardValues {
	confirmPassword: string;
	dataLocation: string;
	handle: string;
	hostname: string;
	password: string;
}

export function ProvisioningWizard(): JSX.Element {
	const navigate = useNavigate();
	const [step, setStep] = useState(0);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [formError, setFormError] = useState('');

	const [values, setValues] = useState<WizardValues>({
		confirmPassword: '',
		dataLocation: 'auto',
		handle: '',
		hostname: '',
		password: '',
	});

	function updateValue<K extends keyof WizardValues>(
		key: K,
		value: WizardValues[K],
	) {
		setValues((prev) => ({ ...prev, [key]: value }));
	}

	function canAdvance(): boolean {
		switch (step) {
			case 0:
				return HostnameSchema.safeParse(values.hostname).success;
			case 1:
				return values.handle.length > 0;
			case 2:
				return (
					PasswordSchema.safeParse(values.password).success &&
					values.password === values.confirmPassword
				);
			case 3:
				return true;
			default:
				return false;
		}
	}

	async function handleCreate() {
		setIsSubmitting(true);
		setFormError('');

		try {
			const result = await createPds({
				data: {
					dataLocation: values.dataLocation as 'auto',
					handle: values.handle,
					hostname: values.hostname,
					password: values.password,
				},
			});

			toast('PDS created successfully!', { type: 'success' });
			navigate({ to: '/dashboard' });
		} catch (error) {
			const message =
				error instanceof Error ? error.message : 'Failed to create PDS';
			setFormError(message);
			toast(message, { type: 'error' });
		} finally {
			setIsSubmitting(false);
		}
	}

	return (
		<div className='mx-auto max-w-lg'>
			{/* Step indicator */}
			<div className='mb-8 flex items-center justify-center gap-2'>
				{STEPS.map((label, i) => (
					<div
						className='flex items-center gap-2'
						key={label}>
						<div
							className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium ${
								i === step
									? 'bg-accent text-accent-foreground'
									: i < step
										? 'bg-accent/20 text-accent'
										: 'bg-surface-secondary text-text-muted'
							}`}>
							{i < step ? '\u2713' : i + 1}
						</div>
						{i < STEPS.length - 1 && (
							<div
								className={`h-0.5 w-6 ${i < step ? 'bg-accent' : 'bg-surface-secondary'}`}
							/>
						)}
					</div>
				))}
			</div>

			<h2 className='text-text-primary mb-1 text-lg font-semibold'>
				{STEPS[step]}
			</h2>

			{/* Step 0: Hostname */}
			{step === 0 && (
				<div className='space-y-4'>
					<p className='text-text-secondary text-sm'>
						Choose a subdomain for your PDS. This is where your data
						will live.
					</p>
					<div>
						<InputField
							label='Subdomain'
							onChange={(e) =>
								updateValue(
									'hostname',
									(e.target as HTMLInputElement).value
										.toLowerCase()
										.replace(/[^a-z0-9-]/g, ''),
								)
							}
							placeholder='alice'
							value={values.hostname}
						/>
						{values.hostname && (
							<p className='text-text-muted mt-1 text-xs'>
								Your PDS will be at{' '}
								<span className='text-text-primary font-mono'>
									{values.hostname}.pds.example.com
								</span>
							</p>
						)}
					</div>
				</div>
			)}

			{/* Step 1: Handle */}
			{step === 1 && (
				<div className='space-y-4'>
					<p className='text-text-secondary text-sm'>
						Your AT Protocol handle is your identity on Bluesky and
						the wider network.
					</p>
					<InputField
						label='Handle'
						onChange={(e) =>
							updateValue(
								'handle',
								(e.target as HTMLInputElement).value,
							)
						}
						placeholder={`${values.hostname}.pds.example.com`}
						value={values.handle}
					/>
					<p className='text-text-muted text-xs'>
						You can use your subdomain as your handle, or set a
						custom domain handle later.
					</p>
					{!values.handle && values.hostname && (
						<Button
							onClick={() =>
								updateValue(
									'handle',
									`${values.hostname}.pds.example.com`,
								)
							}
							size='sm'
							variant='secondary'>
							Use {values.hostname}.pds.example.com
						</Button>
					)}
				</div>
			)}

			{/* Step 2: Password */}
			{step === 2 && (
				<div className='space-y-4'>
					<p className='text-text-secondary text-sm'>
						This is the password you'll use to sign in to your PDS
						from Bluesky apps.
					</p>
					<InputField
						autoComplete='new-password'
						label='Password'
						onChange={(e) =>
							updateValue(
								'password',
								(e.target as HTMLInputElement).value,
							)
						}
						placeholder='At least 8 characters'
						type='password'
						value={values.password}
					/>
					<InputField
						autoComplete='new-password'
						error={
							values.confirmPassword &&
							values.password !== values.confirmPassword
								? 'Passwords do not match'
								: undefined
						}
						label='Confirm password'
						onChange={(e) =>
							updateValue(
								'confirmPassword',
								(e.target as HTMLInputElement).value,
							)
						}
						placeholder='Repeat your password'
						type='password'
						value={values.confirmPassword}
					/>
				</div>
			)}

			{/* Step 3: Data Location */}
			{step === 3 && (
				<div className='space-y-4'>
					<p className='text-text-secondary text-sm'>
						Choose where your data is stored. The EU option
						guarantees data stays within the European Union.
					</p>
					<Select
						label='Data region'
						onValueChange={(val) =>
							updateValue('dataLocation', val ?? 'auto')
						}
						options={DATA_LOCATION_OPTIONS}
						value={values.dataLocation}
					/>
					<div className='border-border bg-surface-secondary rounded-lg border p-3'>
						<p className='text-text-muted text-xs'>
							This cannot be changed after your PDS is created.
						</p>
					</div>
				</div>
			)}

			{/* Step 4: Review */}
			{step === 4 && (
				<div className='space-y-4'>
					<p className='text-text-secondary text-sm'>
						Review your PDS configuration before creating it.
					</p>
					<dl className='border-border divide-border divide-y rounded-lg border'>
						<div className='flex justify-between px-4 py-3'>
							<dt className='text-text-muted text-sm'>
								Hostname
							</dt>
							<dd className='text-text-primary font-mono text-sm'>
								{values.hostname}.pds.example.com
							</dd>
						</div>
						<div className='flex justify-between px-4 py-3'>
							<dt className='text-text-muted text-sm'>Handle</dt>
							<dd className='text-text-primary font-mono text-sm'>
								{values.handle}
							</dd>
						</div>
						<div className='flex justify-between px-4 py-3'>
							<dt className='text-text-muted text-sm'>DID</dt>
							<dd className='text-text-primary font-mono text-sm'>
								did:web:{values.hostname}.pds.example.com
							</dd>
						</div>
						<div className='flex justify-between px-4 py-3'>
							<dt className='text-text-muted text-sm'>Region</dt>
							<dd className='text-text-primary text-sm'>
								{DATA_LOCATION_OPTIONS.find(
									(o) => o.value === values.dataLocation,
								)?.label ?? values.dataLocation}
							</dd>
						</div>
					</dl>

					{formError && (
						<p className='text-danger text-center text-sm'>
							{formError}
						</p>
					)}
				</div>
			)}

			{/* Navigation */}
			<div className='mt-8 flex justify-between'>
				<Button
					disabled={step === 0}
					onClick={() => setStep((s) => s - 1)}
					variant='secondary'>
					Back
				</Button>

				{step < STEPS.length - 1 ? (
					<Button
						disabled={!canAdvance()}
						onClick={() => setStep((s) => s + 1)}>
						Continue
					</Button>
				) : (
					<Button
						disabled={isSubmitting}
						onClick={handleCreate}>
						{isSubmitting ? 'Creating PDS...' : 'Create PDS'}
					</Button>
				)}
			</div>
		</div>
	);
}
