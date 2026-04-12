import { createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';

import { getUserPds } from '~/actions/pds.action';

const FREE_TIER_LIMIT_BYTES = 1_073_741_824; // 1 GB

function formatBytes(bytes: number): string {
	if (bytes === 0) return '0 B';
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	const i = Math.floor(Math.log(bytes) / Math.log(1024));
	return `${(bytes / 1024 ** i).toFixed(1)} ${units[i]}`;
}

export const Route = createFileRoute('/_protected/pds/storage')({
	loader: async () => {
		const pds = await getUserPds();
		if (!pds) throw redirect({ to: '/pds/new' });
		// TODO(@nuro): Load blob_usage data for the PDS
		return { pds, usage: { objectCount: 0, storageBytesUsed: 0 } };
	},
	component: PdsStoragePage,
});

function PdsStoragePage(): JSX.Element {
	const { pds, usage } = Route.useLoaderData();
	const usagePercent = Math.min(
		(usage.storageBytesUsed / FREE_TIER_LIMIT_BYTES) * 100,
		100,
	);

	return (
		<div>
			<h1 className='text-text-primary text-2xl font-bold'>Storage</h1>
			<p className='text-text-secondary mt-1 text-sm'>
				Monitor your PDS blob storage usage.
			</p>

			<div className='mt-8 space-y-6'>
				{/* Usage overview */}
				<div className='border-border rounded-lg border p-5'>
					<h2 className='text-text-primary text-base font-semibold'>
						Blob Storage
					</h2>
					<div className='mt-4'>
						<div className='flex items-baseline justify-between'>
							<span className='text-text-primary text-2xl font-bold'>
								{formatBytes(usage.storageBytesUsed)}
							</span>
							<span className='text-text-muted text-sm'>
								of {formatBytes(FREE_TIER_LIMIT_BYTES)} free
								tier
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
								{usage.objectCount.toLocaleString()}
							</dd>
						</div>
						<div>
							<dt className='text-text-muted text-xs'>Tier</dt>
							<dd className='text-text-primary text-lg font-semibold capitalize'>
								{pds.tier}
							</dd>
						</div>
					</dl>
				</div>

				{/* Billing info */}
				<div className='border-border rounded-lg border p-5'>
					<h2 className='text-text-primary text-base font-semibold'>
						Billing
					</h2>
					<p className='text-text-secondary mt-2 text-sm'>
						The free tier includes 1 GB of blob storage. Beyond
						that, you'll only pay for the storage you use.
					</p>
				</div>
			</div>
		</div>
	);
}
