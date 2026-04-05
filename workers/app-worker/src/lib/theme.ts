/**
 * Inline script to prevent FOUC.
 *
 * Injected into <head> in __root.tsx.
 *
 * Reads the theme and accent-color cookies and applies
 * `.dark` and `.theme-{color}` classes before first paint.
 */
export const THEME_SCRIPT = `
(function() {
	var d = document.documentElement;
	var c = document.cookie;
	var t = c.match(/(?:^|;)\\s*theme=([^;]*)/);
	var theme = t ? t[1] : 'system';
	var dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
	d.classList.toggle('dark', dark);
	if (theme === 'system') {
		window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function(e) {
			d.classList.toggle('dark', e.matches);
		});
	}
	var a = c.match(/(?:^|;)\\s*accent-color=([^;]*)/);
	var accent = a ? a[1] : 'blue';
	if (accent && accent !== 'blue') {
		d.classList.add('theme-' + accent);
	}
})();
`;
