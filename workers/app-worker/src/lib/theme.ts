/**
 * Inline script to prevent FOUC.
 *
 * Injected into <head> in __root.tsx.
 *
 * Reads the theme cookie and applies the .dark class before first paint.
 */
export const THEME_SCRIPT = `
(function() {
	var t = document.cookie.match(/(?:^|;)\\s*theme=([^;]*)/);
	var theme = t ? t[1] : 'system';
	var dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
	document.documentElement.classList.toggle('dark', dark);
	if (theme === 'system') {
		window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function(e) {
			document.documentElement.classList.toggle('dark', e.matches);
		});
	}
})();
`;
