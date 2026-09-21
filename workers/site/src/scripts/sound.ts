import { defineSound, ensureReady } from '@web-kits/audio';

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
		frequency: 1500,
		type: 'sine',
	},
});

let soundEnabled = false;
try {
	soundEnabled = localStorage.getItem('sound-effects') === 'on';
} catch {
	// Sound stays off if storage is unavailable.
}

function syncSound(): void {
	document
		.querySelector('[data-sound-toggle]')
		?.setAttribute('aria-pressed', String(soundEnabled));
}

function playSound(): void {
	if (!soundEnabled) return;

	void ensureReady()
		.then(() => {
			if (soundEnabled) playClick();
		})
		.catch(() => undefined);
}

syncSound();
document.addEventListener('astro:after-swap', syncSound);
document.addEventListener('mousedown', playSound);
document.addEventListener('click', (event) => {
	if (
		!(event.target instanceof Element) ||
		!event.target.closest('[data-sound-toggle]')
	) {
		return;
	}

	soundEnabled = !soundEnabled;
	try {
		localStorage.setItem('sound-effects', soundEnabled ? 'on' : 'off');
	} catch {
		// The selected setting still applies for this page.
	}
	syncSound();
	playSound();
});
