import { useEffect, useRef } from 'react';
import { toast } from '~/components/ui/toast';
import { useOnlineStatus } from '~/hooks/use-online-status';

export function OfflineToastListener(): null {
	const isOnline = useOnlineStatus();
	const previousRef = useRef<boolean>(isOnline);

	useEffect(() => {
		if (previousRef.current === isOnline) return;
		previousRef.current = isOnline;

		if (isOnline) {
			toast('Your connection is back.', {
				title: 'Back online',
				type: 'success',
			});
			return;
		}

		toast('Some features may be unavailable until you reconnect.', {
			title: "You're offline",
			type: 'error',
		});
	}, [isOnline]);

	return null;
}
