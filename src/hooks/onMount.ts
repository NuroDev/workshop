import { useEffect } from 'preact/hooks';

import type { EffectCallback } from 'preact/hooks';

/**
 * Accepts a function that contains imperative, possibly effectful code.
 * The effects run when the component mounts, and clean up when the component unmounts.
 *
 * @param effect Imperative function that can return a cleanup function
 * @param inputs If present, effect will only activate if the values in the list change (using ===).
 */
export function onMount(callback: EffectCallback) {
	return useEffect(callback, []);
}
