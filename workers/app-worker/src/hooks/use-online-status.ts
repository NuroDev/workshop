import { useEffect, useState } from 'react';

/**
 * Tracks browser connectivity via the `online` / `offline` window events.
 * Returns `true` during SSR so nothing renders as offline before hydration.
 */
export function useOnlineStatus(): boolean {
	const [isOnline, setIsOnline] = useState<boolean>(() => {
		if (typeof navigator === 'undefined') return true;
		return navigator.onLine;
	});

	useEffect(() => {
		const handleOnline = () => setIsOnline(true);
		const handleOffline = () => setIsOnline(false);

		window.addEventListener('online', handleOnline);
		window.addEventListener('offline', handleOffline);

		return () => {
			window.removeEventListener('online', handleOnline);
			window.removeEventListener('offline', handleOffline);
		};
	}, []);

	return isOnline;
}
