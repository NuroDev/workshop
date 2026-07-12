import type { PlayerInput } from '~/shared/protocol';

const KEY_MAP: Record<string, keyof PlayerInput> = {
	ArrowDown: 'reverse',
	ArrowLeft: 'left',
	ArrowRight: 'right',
	ArrowUp: 'forward',
	KeyA: 'left',
	KeyD: 'right',
	KeyS: 'reverse',
	KeyW: 'forward',
	Space: 'fire',
};

/**
 * Tracks keyboard state for tank controls and reports the full boolean input
 * set whenever it changes (not on every keystroke).
 *
 * @param onChange - Called with the latest input set whenever it changes.
 *
 * @returns A teardown function that removes all listeners.
 */
export function trackInput(onChange: (input: PlayerInput) => void): () => void {
	const state: PlayerInput = {
		fire: false,
		forward: false,
		left: false,
		reverse: false,
		right: false,
	};

	function emit(): void {
		onChange({ ...state });
	}

	function handleKeydown(event: KeyboardEvent): void {
		const field = KEY_MAP[event.code];
		if (!field) return;
		event.preventDefault();
		if (state[field]) return;
		state[field] = true;
		emit();
	}

	function handleKeyup(event: KeyboardEvent): void {
		const field = KEY_MAP[event.code];
		if (!field) return;
		event.preventDefault();
		if (!state[field]) return;
		state[field] = false;
		emit();
	}

	function handleBlur(): void {
		let changed = false;
		for (const field of Object.keys(state) as Array<keyof PlayerInput>) {
			if (!state[field]) continue;
			state[field] = false;
			changed = true;
		}
		if (changed) emit();
	}

	window.addEventListener('keydown', handleKeydown);
	window.addEventListener('keyup', handleKeyup);
	window.addEventListener('blur', handleBlur);

	return () => {
		window.removeEventListener('keydown', handleKeydown);
		window.removeEventListener('keyup', handleKeyup);
		window.removeEventListener('blur', handleBlur);
	};
}
