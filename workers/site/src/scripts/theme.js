// Runs in the `<head>` before the first paint, so that a saved theme does not flash.
// `astro.config.ts` hashes this file for the Content-Security-Policy.
{
	const STORAGE_KEY = 'theme';
	const systemTheme = matchMedia('(prefers-color-scheme: dark)');

	// Saves `chosen` when given one, then reads the saved theme. A browser can block storage,
	// and then a choice lasts until the next page.
	function saveAndReadTheme(chosen) {
		// oxlint-disable-next-line nurodev/result/no-try-catch -- No bundler builds this script, so it cannot import `better-result`.
		try {
			if (chosen) {
				localStorage.setItem(STORAGE_KEY, chosen);
			}
			return localStorage.getItem(STORAGE_KEY);
		} catch {
			return chosen;
		}
	}

	function applyTheme(chosen) {
		const saved = saveAndReadTheme(chosen);
		const dark = saved === 'dark' || (saved !== 'light' && systemTheme.matches);

		document.documentElement.classList.toggle('dark', dark);
		for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
			meta.setAttribute('content', dark ? '#09090b' : '#ffffff');
		}
	}

	applyTheme();
	systemTheme.addEventListener('change', () => {
		applyTheme();
	});
	// A page that `<ClientRouter />` swaps in arrives without the class.
	document.addEventListener('astro:after-swap', () => {
		applyTheme();
	});
	document.addEventListener('click', (event) => {
		const toggle = document.querySelector('[data-theme-toggle]');
		if (!toggle || !event.composedPath().includes(toggle)) return;

		const dark = document.documentElement.classList.contains('dark');
		applyTheme(dark ? 'light' : 'dark');
	});
}
