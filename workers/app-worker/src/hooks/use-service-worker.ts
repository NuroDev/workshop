import { useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';

/**
 * Registers the offline-fallback service worker and warms the offline route's
 * code-split chunk so it's available from cache when the browser goes offline.
 */
export function useServiceWorker(): void {
	const router = useRouter();

	useEffect(() => {
		if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

		void navigator.serviceWorker.register('/sw.js', { scope: '/' });
		void router.preloadRoute({ to: '/offline' });
	}, [router]);
}
