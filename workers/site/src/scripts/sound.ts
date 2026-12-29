import { defineSound, ensureReady } from '@web-kits/audio';
import { Result } from 'better-result';

const STORAGE_KEY = 'sound-effects';

const playClick = defineSound({
	envelope: {
		attack: 0,
		decay: 0.015,
		release: 0.005,
		sustain: 0,
	},
	gain: 0.06,
	source: {
		fm: {
			depth: 40,
			ratio: 0.5,
		},
		frequency: 1_500,
		type: 'sine',
	},
});

// A browser can block storage. The sounds then start off, and the toggle works until the page reloads.
let enabled = Result.try(() => localStorage.getItem(STORAGE_KEY) === 'on').unwrapOr(
	false,
);

function findToggle(): Element | null {
	return document.querySelector('[data-sound-toggle]');
}

function syncToggle(): void {
	findToggle()?.setAttribute('aria-pressed', String(enabled));
}

async function playSound(): Promise<void> {
	if (!enabled) return;

	// A browser starts audio only after the visitor has used the page.
	const ready = await Result.tryPromise(async () => ensureReady());
	if (ready.isOk()) {
		playClick();
	}
}

syncToggle();
// A page that `<ClientRouter />` swaps in arrives with the toggle off.
document.addEventListener('astro:after-swap', syncToggle);
document.addEventListener('mousedown', () => {
	void playSound();
});
document.addEventListener('click', (event) => {
	const toggle = findToggle();
	if (!toggle || !event.composedPath().includes(toggle)) return;

	enabled = !enabled;
	Result.try(() => {
		localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
	});
	syncToggle();
	void playSound();
});
