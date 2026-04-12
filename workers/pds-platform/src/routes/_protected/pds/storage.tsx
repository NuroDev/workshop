import { createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';
import { getUsage } from '~/actions/billing.action';
import { getUserPds } from '~/actions/pds.action';

function formatBytes(bytes: number): string {
	if (bytes === 0) return '0 B';
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	const i = Math.floor(Math.log(bytes) / Math.log(1024));
	return `${(bytes / 1024 ** i).toFixed(1)} ${units[i]}`;
}

export const Route = createFileRoute('/_protected/pds/storage')({
	component: PdsStoragePage,
	loader: async () => {
		const pds = await getUserPds();
		if (!pds) throw redirect({ to: '/pds/new' });
		const usage = await getUsage();
		return { pds, usage };
	},
});

function PdsStoragePage(): JSX.Element {
	const { pds, usage } = Route.useLoaderData();
	const usagePercent = usage ? usage.usagePercent * 100 : 0;

	return (
		<div>
			<h1 className='text-text-primary text-2xl font-bold'>Storage</h1>
			<p className='text-text-secondary mt-1 text-sm'>
				Monitor your PDS blob storage usage.
			</p>

			<div className='mt-8 space-y-6'>
				{/* Suspension alert */}
				{pds.status === 'suspended' && (
					<div className='border-danger/30 bg-danger/5 rounded-lg border p-4'>
						<p className='text-danger text-sm font-medium'>
							Your PDS is suspended
						</p>
						<p className='text-text-secondary mt-1 text-sm'>
							You've exceeded your storage quota. Upgrade your plan to
							reactivate your PDS.
						</p>
					</div>
				)}

				{/* Usage warning */}
				{usage?.warning && !usage.overLimit && (
					<div className='rounded-lg border border-yellow-500/30 bg-yellow-500/5 p-4'>
						<p className='text-sm font-medium text-yellow-500'>
							Approaching storage limit
						</p>
						<p className='text-text-secondary mt-1 text-sm'>
							You're using over 80% of your free tier storage. Consider
							upgrading soon.
						</p>
					</div>
				)}

				{/* Usage overview */}
				<div className='border-border rounded-lg border p-5'>
					<h2 className='text-text-primary text-base font-semibold'>
						Blob Storage
					</h2>
					<div className='mt-4'>
						<div className='flex items-baseline justify-between'>
							<span className='text-text-primary text-2xl font-bold'>
								{usage ? formatBytes(usage.storageBytesUsed) : '—'}
							</span>
							<span className='text-text-muted text-sm'>
								of {usage ? formatBytes(usage.limitBytes) : '1.0 GB'}{' '}
								{usage?.tier ?? 'free'} tier
							</span>
						</div>
						{/* Progress bar */}
						<div className='bg-surface-secondary mt-3 h-2 w-full overflow-hidden rounded-full'>
							<div
								className={`h-full rounded-full transition-all ${
									usagePercent > 90
										? 'bg-danger'
										: usagePercent > 70
											? 'bg-yellow-500'
											: 'bg-accent'
								}`}
								style={{ width: `${usagePercent}%` }}
							/>
						</div>
					</div>

					<dl className='mt-4 grid grid-cols-2 gap-4'>
						<div>
							<dt className='text-text-muted text-xs'>Objects</dt>
							<dd className='text-text-primary text-lg font-semibold'>
								{usage?.objectCount.toLocaleString() ?? '0'}
							</dd>
						</div>
						<div>
							<dt className='text-text-muted text-xs'>Tier</dt>
							<dd className='text-text-primary text-lg font-semibold capitalize'>
								{usage?.tier ?? pds.tier}
							</dd>
						</div>
					</dl>
				</div>

				{/* Billing info */}
				<div className='border-border rounded-lg border p-5'>
					<h2 className='text-text-primary text-base font-semibold'>Billing</h2>
					<p className='text-text-secondary mt-2 text-sm'>
						The free tier includes 1 GB of blob storage. The pro tier extends
						this to 10 GB. Beyond that, you'll only pay for the storage you
						use.
					</p>
				</div>
			</div>
		</div>
	);
}
