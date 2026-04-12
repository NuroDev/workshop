import { Link } from '@tanstack/react-router';
import type { JSX } from 'react';

import type { pdsInstance } from '~/db/schema';
import { Button } from '~/components/ui/button';

type PdsInstance = typeof pdsInstance.$inferSelect;

const STATUS_STYLES: Record<string, { className: string; label: string }> = {
	active: { className: 'bg-green-500/10 text-green-500', label: 'Active' },
	deactivated: { className: 'bg-yellow-500/10 text-yellow-500', label: 'Deactivated' },
	error: { className: 'bg-red-500/10 text-red-500', label: 'Error' },
	provisioning: { className: 'bg-blue-500/10 text-blue-500', label: 'Provisioning' },
	suspended: { className: 'bg-red-500/10 text-red-500', label: 'Suspended' },
};

interface PdsDashboardProps {
	pds: PdsInstance;
}

export function PdsDashboard({ pds }: PdsDashboardProps): JSX.Element {
	const statusInfo = STATUS_STYLES[pds.status] ?? STATUS_STYLES.error;

	return (
		<div className='space-y-6'>
			{/* Status + hostname header */}
			<div className='border-border rounded-lg border p-5'>
				<div className='flex items-center justify-between'>
					<div>
						<div className='flex items-center gap-2'>
							<h2 className='text-text-primary text-lg font-semibold'>
								{pds.pdsHostname}
							</h2>
							<span
								className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusInfo.className}`}>
								{statusInfo.label}
							</span>
						</div>
						<p className='text-text-muted mt-1 font-mono text-xs'>
							{pds.did}
						</p>
					</div>
					{pds.status === 'active' && (
						<a
							className='text-accent hover:text-accent-hover text-sm'
							href={`https://${pds.pdsHostname}`}
							rel='noopener noreferrer'
							target='_blank'>
							Visit PDS
						</a>
					)}
				</div>

				{pds.status === 'error' && pds.provisioningError && (
					<div className='bg-danger/10 mt-4 rounded-md p-3'>
						<p className='text-danger text-sm'>
							{pds.provisioningError}
						</p>
					</div>
				)}
			</div>

			{/* Info grid */}
			<div className='grid grid-cols-1 gap-6 sm:grid-cols-2'>
				<div className='border-border rounded-lg border p-5'>
					<h3 className='text-text-muted text-sm font-medium'>
						Identity
					</h3>
					<dl className='mt-3 space-y-2'>
						<div>
							<dt className='text-text-muted text-xs'>Handle</dt>
							<dd className='text-text-primary font-mono text-sm'>
								@{pds.handle}
							</dd>
						</div>
						<div>
							<dt className='text-text-muted text-xs'>DID</dt>
							<dd className='text-text-primary truncate font-mono text-xs'>
								{pds.did}
							</dd>
						</div>
					</dl>
				</div>

				<div className='border-border rounded-lg border p-5'>
					<h3 className='text-text-muted text-sm font-medium'>
						Configuration
					</h3>
					<dl className='mt-3 space-y-2'>
						<div>
							<dt className='text-text-muted text-xs'>
								Data Region
							</dt>
							<dd className='text-text-primary text-sm'>
								{pds.dataLocation === 'auto'
									? 'Automatic'
									: pds.dataLocation.toUpperCase()}
							</dd>
						</div>
						<div>
							<dt className='text-text-muted text-xs'>Tier</dt>
							<dd className='text-text-primary text-sm capitalize'>
								{pds.tier}
							</dd>
						</div>
					</dl>
				</div>
			</div>

			{/* Quick actions */}
			<div className='flex gap-3'>
				<Link to='/pds/settings'>
					<Button
						size='sm'
						variant='secondary'>
						Settings
					</Button>
				</Link>
				<Link to='/pds/domains'>
					<Button
						size='sm'
						variant='secondary'>
						Domains
					</Button>
				</Link>
				<Link to='/pds/storage'>
					<Button
						size='sm'
						variant='secondary'>
						Storage
					</Button>
				</Link>
			</div>
		</div>
	);
}
