import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import {
	requestIdentityToken,
	resolveHandle,
	startMigration,
	updateIdentity,
} from '~/actions/migration.action';
import { getUserPds } from '~/actions/pds.action';
import { Button } from '~/components/ui/button';
import { InputField } from '~/components/ui/input';
import { Select } from '~/components/ui/select';
import { toast } from '~/components/ui/toast';

export const Route = createFileRoute('/_protected/pds/migrate')({
	beforeLoad: async () => {
		const pds = await getUserPds();
		if (pds) throw redirect({ to: '/dashboard' });
	},
	component: MigratePage,
});

type MigrationStep = 'resolve' | 'configure' | 'migrating' | 'identity' | 'complete';

const DATA_LOCATION_OPTIONS = [
	{ label: 'Automatic (closest region)', value: 'auto' },
	{ label: 'European Union (GDPR guarantee)', value: 'eu' },
	{ label: 'Western North America', value: 'wnam' },
	{ label: 'Eastern North America', value: 'enam' },
	{ label: 'Western Europe', value: 'weur' },
	{ label: 'Asia Pacific', value: 'apac' },
];

interface ResolvedInfo {
	did: string;
	handle: string;
	pdsEndpoint: string;
}

interface MigrationResult {
	blobsFailed: number;
	blobsTransferred: number;
	did: string;
	pdsHostname: string;
	sourceAccessJwt: string;
	sourcePdsEndpoint: string;
}

function MigratePage(): JSX.Element {
	const navigate = useNavigate();
	const [step, setStep] = useState<MigrationStep>('resolve');
	const [error, setError] = useState('');

	// Step 1: Resolve
	const [handle, setHandle] = useState('');
	const [isResolving, setIsResolving] = useState(false);
	const [resolved, setResolved] = useState<ResolvedInfo | null>(null);

	// Step 2: Configure
	const [hostname, setHostname] = useState('');
	const [password, setPassword] = useState('');
	const [confirmPassword, setConfirmPassword] = useState('');
	const [sourcePassword, setSourcePassword] = useState('');
	const [dataLocation, setDataLocation] = useState('auto');

	// Step 3: Migration result
	const [migrationResult, setMigrationResult] = useState<MigrationResult | null>(null);
	// Step 4: Identity update
	const [plcToken, setPlcToken] = useState('');
	const [isRequestingToken, setIsRequestingToken] = useState(false);
	const [tokenRequested, setTokenRequested] = useState(false);
	const [isUpdatingIdentity, setIsUpdatingIdentity] = useState(false);

	async function handleResolve() {
		setIsResolving(true);
		setError('');
		try {
			const result = await resolveHandle({ data: { handle } });
			setResolved(result);
			setStep('configure');
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Failed to resolve handle');
		} finally {
			setIsResolving(false);
		}
	}

	async function handleStartMigration() {
		if (!resolved) return;
		setError('');
		setStep('migrating');

		try {
			const result = await startMigration({
				data: {
					dataLocation: dataLocation as 'auto',
					handle: resolved.handle,
					hostname,
					password,
					sourcePassword,
				},
			});
			setMigrationResult(result);
			setStep('identity');
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Migration failed');
			setStep('configure');
			toast('Migration failed', { type: 'error' });
		}
	}

	async function handleRequestToken() {
		if (!migrationResult) return;
		setIsRequestingToken(true);
		try {
			await requestIdentityToken({
				data: {
					sourceAccessJwt: migrationResult.sourceAccessJwt,
					sourcePdsEndpoint: migrationResult.sourcePdsEndpoint,
				},
			});
			setTokenRequested(true);
			toast('Check your email for the confirmation token.', {
				type: 'success',
			});
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Failed to request token');
		} finally {
			setIsRequestingToken(false);
		}
	}

	async function handleUpdateIdentity() {
		if (!migrationResult) return;
		setIsUpdatingIdentity(true);
		setError('');
		try {
			await updateIdentity({
				data: {
					plcToken,
					sourceAccessJwt: migrationResult.sourceAccessJwt,
					sourcePdsEndpoint: migrationResult.sourcePdsEndpoint,
				},
			});
			setStep('complete');
			toast('Identity updated successfully!', { type: 'success' });
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Failed to update identity');
		} finally {
			setIsUpdatingIdentity(false);
		}
	}

	return (
		<div className='py-8'>
			<div className='mb-8 text-center'>
				<h1 className='text-text-primary text-2xl font-bold'>
					Migrate Your Account
				</h1>
				<p className='text-text-secondary mt-2 text-sm'>
					Move your existing Bluesky account to your own PDS.
				</p>
			</div>

			<div className='mx-auto max-w-lg'>
				{/* Step 1: Resolve handle */}
				{step === 'resolve' && (
					<div className='space-y-4'>
						<p className='text-text-secondary text-sm'>
							Enter your current Bluesky handle to begin the migration
							process.
						</p>
						<InputField
							label='Bluesky Handle'
							onChange={(e) =>
								setHandle((e.target as HTMLInputElement).value)
							}
							placeholder='alice.bsky.social'
							value={handle}
						/>

						{error && <p className='text-danger text-sm'>{error}</p>}

						<Button
							disabled={!handle || isResolving}
							onClick={handleResolve}>
							{isResolving ? 'Resolving...' : 'Look up account'}
						</Button>
					</div>
				)}

				{/* Step 2: Configure new PDS */}
				{step === 'configure' && resolved && (
					<div className='space-y-6'>
						{/* Resolved account info */}
						<div className='border-accent/30 bg-accent/5 rounded-lg border p-4'>
							<p className='text-text-primary text-sm font-medium'>
								Account found
							</p>
							<dl className='mt-2 space-y-1'>
								<div className='flex gap-2 text-sm'>
									<dt className='text-text-muted'>Handle:</dt>
									<dd className='text-text-primary font-mono'>
										@{resolved.handle}
									</dd>
								</div>
								<div className='flex gap-2 text-sm'>
									<dt className='text-text-muted'>DID:</dt>
									<dd className='text-text-primary truncate font-mono text-xs'>
										{resolved.did}
									</dd>
								</div>
								<div className='flex gap-2 text-sm'>
									<dt className='text-text-muted'>Current PDS:</dt>
									<dd className='text-text-primary font-mono text-xs'>
										{resolved.pdsEndpoint}
									</dd>
								</div>
							</dl>
						</div>

						<InputField
							label='Source PDS Password'
							onChange={(e) =>
								setSourcePassword((e.target as HTMLInputElement).value)
							}
							placeholder='Your current Bluesky password'
							type='password'
							value={sourcePassword}
						/>

						<hr className='border-border' />

						<InputField
							label='New PDS Subdomain'
							onChange={(e) =>
								setHostname(
									(e.target as HTMLInputElement).value
										.toLowerCase()
										.replace(/[^a-z0-9-]/g, ''),
								)
							}
							placeholder='alice'
							value={hostname}
						/>
						{hostname && (
							<p className='text-text-muted -mt-3 text-xs'>
								Your PDS will be at{' '}
								<span className='font-mono'>
									{hostname}.pds.atmosphere.build
								</span>
							</p>
						)}

						<InputField
							autoComplete='new-password'
							label='New PDS Password'
							onChange={(e) =>
								setPassword((e.target as HTMLInputElement).value)
							}
							placeholder='At least 8 characters'
							type='password'
							value={password}
						/>
						<InputField
							autoComplete='new-password'
							error={
								confirmPassword && password !== confirmPassword
									? 'Passwords do not match'
									: undefined
							}
							label='Confirm New Password'
							onChange={(e) =>
								setConfirmPassword((e.target as HTMLInputElement).value)
							}
							placeholder='Repeat your password'
							type='password'
							value={confirmPassword}
						/>

						<Select
							label='Data Region'
							onValueChange={(val) => setDataLocation(val ?? 'auto')}
							options={DATA_LOCATION_OPTIONS}
							value={dataLocation}
						/>

						{error && <p className='text-danger text-sm'>{error}</p>}

						<div className='flex gap-3'>
							<Button
								onClick={() => {
									setStep('resolve');
									setResolved(null);
									setError('');
								}}
								variant='secondary'>
								Back
							</Button>
							<Button
								disabled={
									!sourcePassword ||
									!hostname ||
									!password ||
									password !== confirmPassword ||
									password.length < 8
								}
								onClick={handleStartMigration}>
								Start Migration
							</Button>
						</div>
					</div>
				)}

				{/* Step 3: Migrating */}
				{step === 'migrating' && (
					<div className='space-y-4 text-center'>
						<div className='bg-accent/10 text-accent mx-auto flex h-12 w-12 items-center justify-center rounded-full'>
							<svg
								className='h-6 w-6 animate-spin'
								fill='none'
								viewBox='0 0 24 24'>
								<circle
									className='opacity-25'
									cx='12'
									cy='12'
									r='10'
									stroke='currentColor'
									strokeWidth='4'
								/>
								<path
									className='opacity-75'
									d='M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z'
									fill='currentColor'
								/>
							</svg>
						</div>
						<p className='text-text-primary font-medium'>
							Migrating your account...
						</p>
						<p className='text-text-secondary text-sm'>
							This may take a few minutes depending on the size of your
							account.
						</p>
					</div>
				)}

				{/* Step 4: Identity update */}
				{step === 'identity' && migrationResult && (
					<div className='space-y-6'>
						<div className='border-border rounded-lg border p-4'>
							<p className='text-text-primary text-sm font-medium'>
								Data migration complete
							</p>
							<p className='text-text-secondary mt-1 text-sm'>
								{migrationResult.blobsTransferred} blobs transferred
								{migrationResult.blobsFailed > 0 &&
									`, ${migrationResult.blobsFailed} failed`}
							</p>
							<p className='text-text-primary mt-1 font-mono text-xs'>
								{migrationResult.pdsHostname}
							</p>
						</div>

						<div className='space-y-3'>
							<h2 className='text-text-primary text-base font-semibold'>
								Update Your Identity
							</h2>
							<p className='text-text-secondary text-sm'>
								To complete the migration, your DID document needs to
								point to your new PDS. This requires a confirmation token
								sent to your email.
							</p>

							{!tokenRequested ? (
								<Button
									disabled={isRequestingToken}
									onClick={handleRequestToken}>
									{isRequestingToken
										? 'Sending...'
										: 'Send confirmation email'}
								</Button>
							) : (
								<>
									<InputField
										label='Confirmation Token'
										onChange={(e) =>
											setPlcToken(
												(e.target as HTMLInputElement).value,
											)
										}
										placeholder='Paste the token from your email'
										value={plcToken}
									/>

									{error && (
										<p className='text-danger text-sm'>{error}</p>
									)}

									<div className='flex gap-3'>
										<Button
											disabled={!plcToken || isUpdatingIdentity}
											onClick={handleUpdateIdentity}>
											{isUpdatingIdentity
												? 'Updating...'
												: 'Complete Migration'}
										</Button>
										<Button
											onClick={() => navigate({ to: '/dashboard' })}
											variant='secondary'>
											Skip for now
										</Button>
									</div>
								</>
							)}
						</div>
					</div>
				)}

				{/* Step 5: Complete */}
				{step === 'complete' && (
					<div className='space-y-4 text-center'>
						<div className='mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-500/10 text-green-500'>
							&#10003;
						</div>
						<h2 className='text-text-primary text-lg font-semibold'>
							Migration Complete
						</h2>
						<p className='text-text-secondary text-sm'>
							Your account has been migrated to your new PDS. You can now
							sign in to Bluesky apps using your new PDS address.
						</p>
						<Button onClick={() => navigate({ to: '/dashboard' })}>
							Go to Dashboard
						</Button>
					</div>
				)}
			</div>
		</div>
	);
}
