function syncTheme(): void {
	const dark = document.documentElement.classList.contains('dark');

	const toggle = document.querySelector('[data-theme-toggle]');
	toggle?.setAttribute(
		'aria-label',
		dark ? 'Switch to light mode' : 'Switch to dark mode',
	);
	toggle?.setAttribute('aria-pressed', String(dark));

	document
		.querySelector('meta[name="theme-color"]')
		?.setAttribute('content', dark ? '#09090b' : '#ffffff');
}

function applySavedTheme(): void {
	try {
		const storedTheme = localStorage.getItem('theme');
		document.documentElement.classList.toggle(
			'dark',
			storedTheme === 'dark' ||
				(storedTheme !== 'light' &&
					matchMedia('(prefers-color-scheme: dark)').matches),
		);
	} catch {
		document.documentElement.classList.toggle(
			'dark',
			matchMedia('(prefers-color-scheme: dark)').matches,
		);
	}
	syncTheme();
}

applySavedTheme();

document.addEventListener('astro:after-swap', applySavedTheme);
document.addEventListener('click', (event) => {
	if (
		!(event.target instanceof Element) ||
		!event.target.closest('[data-theme-toggle]')
	) {
		return;
	}

	const dark = document.documentElement.classList.toggle('dark');
	try {
		localStorage.setItem('theme', dark ? 'dark' : 'light');
	} catch {
		// The selected theme still applies for this page.
	}

	syncTheme();
});
