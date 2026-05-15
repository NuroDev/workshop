import { describe, expect, it } from 'vitest';
import { extractHtmlMeta } from '~/extract/html-meta';

import manifestAndIcons from '../fixtures/html/manifest-and-icons.html?raw';
import ogOnly from '../fixtures/html/og-only.html?raw';

describe('extractHtmlMeta', () => {
	it('extracts OG name, description, theme-color, and icons', async () => {
		const result = await extractHtmlMeta(ogOnly, 'https://acme.com/');

		expect(result.name).toBe('Acme Corp');
		expect(result.description).toBe(
			"Acme Corp builds widgets you can't live without.",
		);
		expect(result.themeColor).toBe('#ff6633');
		expect(result.logos.map((l) => l.sourceUrl)).toContain(
			'https://acme.com/favicon.ico',
		);
		expect(result.logos.map((l) => l.sourceUrl)).toContain(
			'https://acme.com/apple-icon.png',
		);
	});

	it('classifies social anchors', async () => {
		const result = await extractHtmlMeta(ogOnly, 'https://acme.com/');

		const twitter = result.socials.find((s) => s.kind === 'twitter');
		expect(twitter?.handle).toBe('acmecorp');

		const github = result.socials.find((s) => s.kind === 'github');
		expect(github?.handle).toBe('acme');
	});

	it('expands 3-digit theme-color hex', async () => {
		const result = await extractHtmlMeta(manifestAndIcons, 'https://bigco.com/');

		expect(result.themeColor).toBe('#00cc22');
	});

	it('cleans titles with separators using the domain stem (Anthropic case)', async () => {
		const html = `<!doctype html><html><head><title>Home \\ Anthropic</title></head><body></body></html>`;
		const result = await extractHtmlMeta(html, 'https://anthropic.com/');

		expect(result.name).toBe('Anthropic');
	});

	it('cleans pipe-separated titles', async () => {
		const html = `<!doctype html><html><head><title>Pricing | Stripe</title></head><body></body></html>`;
		const result = await extractHtmlMeta(html, 'https://stripe.com/');

		expect(result.name).toBe('Stripe');
	});

	it('cleans og:title fallback', async () => {
		const html = `<!doctype html><html><head>
			<meta property="og:title" content="Welcome — Acme" />
			<title>some page title</title>
		</head><body></body></html>`;
		const result = await extractHtmlMeta(html, 'https://acme.io/');

		expect(result.name).toBe('Acme');
	});

	it('leaves the raw title alone when no separators are present', async () => {
		const html = `<!doctype html><html><head><title>Just A Name</title></head><body></body></html>`;
		const result = await extractHtmlMeta(html, 'https://example.com/');

		expect(result.name).toBe('Just A Name');
	});

	it('prefers og:site_name even when the title contains a separator', async () => {
		const html = `<!doctype html><html><head>
			<meta property="og:site_name" content="Big Co" />
			<title>Home | Big Co — Where the magic happens</title>
		</head><body></body></html>`;
		const result = await extractHtmlMeta(html, 'https://bigco.example/');

		expect(result.name).toBe('Big Co');
	});
});
