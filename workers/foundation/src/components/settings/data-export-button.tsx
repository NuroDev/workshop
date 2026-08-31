import { useRouter } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import {
	DataExportRateLimitError,
	DataExportStaleSessionError,
	type RecentExport,
	requestDataExport,
} from '~/actions/data-export.action';
import DownloadIcon from '~/assets/icons/download.svg?react';
import { Button } from '~/components/ui/button';
import { toast } from '~/components/ui/toast';

interface DataExportButtonProps {
	exports: Array<RecentExport>;
}

/**
 * Requests a GDPR data export and reflects its status: in-flight spinner,
 * download link when ready, or a request button otherwise.
 */
export function DataExportButton({ exports }: DataExportButtonProps): JSX.Element {
	const router = useRouter();

	const [now] = useState<number>(() => Date.now());
	const [requesting, setRequesting] = useState<boolean>(false);

	const latest = exports[0];
	const isInFlight = latest?.status === 'pending' || latest?.status === 'running';
	const isReady =
		latest?.status === 'ready' &&
		latest.downloadUrl !== null &&
		latest.expiresAt.getTime() > now;

	async function handleRequest(): Promise<void> {
		if (requesting) return;

		setRequesting(true);

		try {
			await requestDataExport();
			toast(
				'Your export is being prepared. We\u2019ll email you when it\u2019s ready.',
				{
					title: 'Export requested',
					type: 'success',
				},
			);
			await router.invalidate();
		} catch (error) {
			const message =
				error instanceof DataExportRateLimitError ||
				error instanceof DataExportStaleSessionError
					? error.message
					: error instanceof Error
						? error.message
						: 'Failed to request export.';
			toast(message, { title: 'Export failed', type: 'error' });
		} finally {
			setRequesting(false);
		}
	}

	if (isInFlight)
		return (
			<div className='text-text-muted flex items-center gap-2 text-xs'>
				<span
					aria-hidden
					className='border-text-muted/40 border-t-accent h-3 w-3 animate-spin rounded-full border-2'
				/>
				<span>Preparing export</span>
			</div>
		);

	if (isReady && latest.downloadUrl) {
		const daysLeft = Math.max(
			1,
			Math.ceil((latest.expiresAt.getTime() - now) / (24 * 60 * 60 * 1000)),
		);
		return (
			<div className='flex flex-col items-end gap-1'>
				<Button
					className='flex items-center gap-2'
					render={
						<a
							aria-label='Download data export'
							download
							href={latest.downloadUrl}
							rel='noopener'
						/>
					}
					size='sm'
					variant='secondary'>
					<DownloadIcon className='h-3 w-3' />
					<span>Download export</span>
				</Button>
				<span className='text-text-muted text-[11px]'>
					Expires in {daysLeft} day{daysLeft === 1 ? '' : 's'}
				</span>
			</div>
		);
	}

	return (
		<Button
			className='flex items-center gap-2'
			disabled={requesting}
			onClick={handleRequest}
			size='sm'
			variant='secondary'>
			<DownloadIcon className='h-3 w-3' />
			<span>{requesting ? 'Requesting\u2026' : 'Request export'}</span>
		</Button>
	);
}
